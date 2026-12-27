use std::path::Path;

pub fn format_run_command(exe_path: &Path) -> String {
    format!("\"{}\"", exe_path.display())
}

#[cfg(target_os = "windows")]
mod imp {
    use super::format_run_command;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyW, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW,
        RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE, REG_SZ,
    };

    const RUN_KEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    const VALUE_NAME: &str = "KazeUta";

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    pub fn is_enabled() -> bool {
        let key_w = to_wide(RUN_KEY);
        let name_w = to_wide(VALUE_NAME);
        let mut hkey = HKEY::default();
        unsafe {
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(key_w.as_ptr()),
                0,
                KEY_QUERY_VALUE,
                &mut hkey,
            ) != ERROR_SUCCESS
            {
                return false;
            }
            let mut size: u32 = 0;
            let status = RegQueryValueExW(
                hkey,
                PCWSTR(name_w.as_ptr()),
                None,
                None,
                None,
                Some(&mut size),
            );
            let _ = RegCloseKey(hkey);
            status == ERROR_SUCCESS && size > 2
        }
    }

    pub fn set_enabled(enable: bool) -> Result<(), String> {
        let key_w = to_wide(RUN_KEY);
        let name_w = to_wide(VALUE_NAME);
        let mut hkey = HKEY::default();

        unsafe {
            let status = if enable {
                RegCreateKeyW(HKEY_CURRENT_USER, PCWSTR(key_w.as_ptr()), &mut hkey)
            } else {
                let open_status = RegOpenKeyExW(
                    HKEY_CURRENT_USER,
                    PCWSTR(key_w.as_ptr()),
                    0,
                    KEY_SET_VALUE,
                    &mut hkey,
                );
                if open_status == ERROR_FILE_NOT_FOUND {
                    return Ok(());
                }
                open_status
            };
            if status != ERROR_SUCCESS {
                let op = if enable {
                    "RegCreateKeyW"
                } else {
                    "RegOpenKeyExW"
                };
                return Err(format!("{op} failed: {}", status.0));
            }

            let result = if enable {
                let exe = std::env::current_exe().map_err(|e| format!("current_exe failed: {e}"))?;
                let cmd_w = to_wide(&format_run_command(&exe));
                let bytes = std::slice::from_raw_parts(cmd_w.as_ptr() as *const u8, cmd_w.len() * 2);
                let set_status = RegSetValueExW(
                    hkey,
                    PCWSTR(name_w.as_ptr()),
                    0,
                    REG_SZ,
                    Some(bytes),
                );
                if set_status == ERROR_SUCCESS {
                    Ok(())
                } else {
                    Err(format!("RegSetValueExW failed: {}", set_status.0))
                }
            } else {
                let del_status = RegDeleteValueW(hkey, PCWSTR(name_w.as_ptr()));
                if del_status == ERROR_SUCCESS || del_status == ERROR_FILE_NOT_FOUND {
                    Ok(())
                } else {
                    Err(format!("RegDeleteValueW failed: {}", del_status.0))
                }
            };

            let _ = RegCloseKey(hkey);
            result
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub fn is_enabled() -> bool {
        false
    }

    pub fn set_enabled(_enable: bool) -> Result<(), String> {
        Ok(())
    }
}

pub use imp::{is_enabled, set_enabled};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_run_command_quotes_path() {
        let p = Path::new(r"C:\Program Files\KazeUta\KazeUta.exe");
        assert_eq!(
            format_run_command(p),
            r#""C:\Program Files\KazeUta\KazeUta.exe""#
        );
    }
}
