//! Per-logon-session pipe. Restrict the ACL to this Windows user, reject network
//! clients, and check the peer binary before reading or sending application data.
use std::{
    ffi::OsString,
    io,
    mem::size_of,
    os::windows::{ffi::OsStringExt, io::AsRawHandle},
    path::{Path, PathBuf},
    ptr::{null, null_mut},
};
use tokio::net::windows::named_pipe::{NamedPipeServer, ServerOptions};
use windows_sys::Win32::{
    Foundation::{CloseHandle, GetLastError, LocalFree, ERROR_ALREADY_EXISTS, HANDLE},
    Security::{
        Authorization::{
            ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW,
        },
        GetTokenInformation, TokenUser, SECURITY_ATTRIBUTES, TOKEN_QUERY, TOKEN_USER,
    },
    System::{
        Pipes::GetNamedPipeClientProcessId,
        RemoteDesktop::ProcessIdToSessionId,
        Threading::{
            CreateMutexW, GetCurrentProcess, OpenProcess, OpenProcessToken,
            QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
        },
    },
};

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(Some(0)).collect()
}
fn checked(ok: i32) -> io::Result<()> {
    if ok == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

pub(super) struct Guard(HANDLE);
impl Drop for Guard {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.0);
        }
    }
}

// Same non-versioned mutex used by tauri-plugin-single-instance. Never
// forward a launch to the old UI. Hold this handle until shutdown completes.
pub(super) fn exclusive() -> io::Result<Guard> {
    let name = wide("io.mijiadesktop.client-sim");
    let handle = unsafe { CreateMutexW(null(), 0, name.as_ptr()) };
    if handle.is_null() {
        return Err(io::Error::last_os_error());
    }
    let guard = Guard(handle);
    if unsafe { GetLastError() } == ERROR_ALREADY_EXISTS {
        return Err(io::ErrorKind::AlreadyExists.into());
    }
    Ok(guard)
}

fn user_sid() -> io::Result<String> {
    // TOKEN_USER has pointer alignment. Keep its backing memory alive until
    // the SID has been copied. ConvertSid... allocates with LocalAlloc.
    unsafe {
        let mut token = null_mut();
        checked(OpenProcessToken(
            GetCurrentProcess(),
            TOKEN_QUERY,
            &mut token,
        ))?;
        let token = Guard(token);
        let mut len = 0;
        GetTokenInformation(token.0, TokenUser, null_mut(), 0, &mut len);
        if len < (size_of::<TOKEN_USER>() as u32) || len > 65536 {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let mut buf = vec![0usize; (len as usize).div_ceil(size_of::<usize>())];
        checked(GetTokenInformation(
            token.0,
            TokenUser,
            buf.as_mut_ptr().cast(),
            len,
            &mut len,
        ))?;
        let sid = (*buf.as_ptr().cast::<TOKEN_USER>()).User.Sid;
        let mut p = null_mut();
        checked(ConvertSidToStringSidW(sid, &mut p))?;
        let mut end = 0;
        while *p.add(end) != 0 {
            end += 1
        }
        let value = String::from_utf16_lossy(std::slice::from_raw_parts(p, end));
        LocalFree(p.cast());
        Ok(value)
    }
}

pub(super) struct Endpoint {
    name: String,
    security: Vec<u16>,
    client: PathBuf,
}

impl Endpoint {
    pub(super) fn new(mode: &str) -> io::Result<Self> {
        let sid = user_sid()?;
        let mut session = 0;
        checked(unsafe { ProcessIdToSessionId(std::process::id(), &mut session) })?;
        Ok(Self {
            name: format!(r"\\.\pipe\mijia-native-v1-{session}-{sid}-{mode}"),
            security: wide(&format!("D:P(A;;GA;;;{sid})")),
            client: std::env::current_exe()?.with_file_name("Mijia.Native.exe"),
        })
    }
    pub(super) fn create(&self, first: bool) -> io::Result<NamedPipeServer> {
        unsafe {
            let mut descriptor = null_mut();
            checked(ConvertStringSecurityDescriptorToSecurityDescriptorW(
                self.security.as_ptr(),
                1,
                &mut descriptor,
                null_mut(),
            ))?;
            let mut sa = SECURITY_ATTRIBUTES {
                nLength: size_of::<SECURITY_ATTRIBUTES>() as u32,
                lpSecurityDescriptor: descriptor,
                bInheritHandle: 0,
            };
            // CreateNamedPipe copies the non-inheritable descriptor.
            let result = ServerOptions::new()
                .first_pipe_instance(first)
                .reject_remote_clients(true)
                .create_with_security_attributes_raw(
                    &self.name,
                    (&mut sa as *mut SECURITY_ATTRIBUTES).cast(),
                );
            LocalFree(descriptor);
            result
        }
    }
    pub(super) fn authorized(&self, pipe: &NamedPipeServer) -> bool {
        let mut pid = 0;
        if unsafe { GetNamedPipeClientProcessId(pipe.as_raw_handle(), &mut pid) } == 0 {
            return false;
        }
        peer_path(pid).is_ok_and(|p| same_binary(&p, &self.client))
    }
}

fn same_binary(first: &Path, second: &Path) -> bool {
    matches!((first.canonicalize(),second.canonicalize()),(Ok(a),Ok(b)) if a==b)
}

fn peer_path(pid: u32) -> io::Result<PathBuf> {
    unsafe {
        let proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if proc.is_null() {
            return Err(io::Error::last_os_error());
        }
        let proc = Guard(proc);
        let mut buf = vec![0; 32768];
        let mut len = buf.len() as u32;
        checked(QueryFullProcessImageNameW(
            proc.0,
            0,
            buf.as_mut_ptr(),
            &mut len,
        ))?;
        Ok(OsString::from_wide(&buf[..len as usize]).into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::windows::named_pipe::ClientOptions;
    #[tokio::test]
    async fn isolated_user_pipe_is_exclusive_and_checks_its_peer() {
        let mut ep = Endpoint::new(&uuid::Uuid::new_v4().to_string()).unwrap();
        let server = ep.create(true).unwrap();
        assert!(ep.create(true).is_err());
        let _peer = ClientOptions::new().open(&ep.name).unwrap();
        server.connect().await.unwrap();
        assert!(!ep.authorized(&server));
        ep.client = std::env::current_exe().unwrap();
        assert!(ep.authorized(&server));
    }
}
