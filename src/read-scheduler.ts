/** In-flight deduplication only. No response, credential or session cache. */
export class ReadScheduler {
  private epoch=0;
  private active=0;
  private pending=new Map<string,{promise:Promise<unknown>;cancel:()=>void}>();
  private queue:Array<()=>void>=[];
  constructor(private readonly limit=4,private readonly capacity=128){}
  reset():void {
    ++this.epoch;
    this.queue.length=0;
    // Release callers immediately. Already dispatched IPC still occupies a slot until it settles.
    for(const job of this.pending.values())job.cancel();
    this.pending.clear();
  }
  read<T>(key:string,send:()=>Promise<T>):Promise<T>{
    const existing=this.pending.get(key);if(existing)return existing.promise as Promise<T>;
    if(this.pending.size>=this.capacity)return Promise.reject({kind:'busy',message:'读取队列繁忙，请稍后重试。',retryable:true});
    const epoch=this.epoch;
    let cancel!:()=>void;
    const result=new Promise<T>((resolve,reject)=>{
      cancel=()=>reject({kind:'staleContext',message:'读取上下文已变化。',retryable:false});
      this.queue.push(()=>{
        ++this.active;
        void Promise.resolve().then(async()=>{
          if(epoch===this.epoch)resolve(await send());
        }).catch(reject).finally(()=>{
          --this.active;this.drain();
        });
      });
    });
    this.pending.set(key,{promise:result,cancel});
    void result.finally(()=>{if(this.pending.get(key)?.promise===result)this.pending.delete(key);}).catch(()=>{});
    this.drain();return result;
  }
  private drain():void{while(this.active<this.limit&&this.queue.length)this.queue.shift()!();}
}
