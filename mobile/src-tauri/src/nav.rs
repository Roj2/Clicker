pub const BUILT_IN_HOST: &str = "tauri.localhost";

pub fn allowed(scheme: &str, host: &str, port: Option<u16>, saved: Option<&str>) -> bool {
    if scheme == "http" && host == BUILT_IN_HOST {
        return true;
    }
    let Some(saved) = saved.filter(|s| !s.is_empty()) else {
        return false;
    };
    if scheme != "https" {
        return false;
    }
    let origin = match port {
        Some(port) => format!("https://{host}:{port}"),
        None => format!("https://{host}"),
    };
    origin == saved || (port.is_none() && host.ends_with(".cloudflareaccess.com"))
}

#[cfg(test)]
mod tests {
    use super::allowed;

    const SAVED: Option<&str> = Some("https://clicker.example.com");

    #[test]
    fn opens_the_saved_site_the_login_and_the_built_in_page() {
        assert!(allowed("https", "clicker.example.com", None, SAVED));
        assert!(allowed("https", "team.cloudflareaccess.com", None, SAVED));
        assert!(allowed("http", "tauri.localhost", None, SAVED));
        assert!(allowed("http", "tauri.localhost", None, None));
    }

    #[test]
    fn respects_the_port() {
        let saved = Some("https://clicker.example.com:8443");
        assert!(allowed("https", "clicker.example.com", Some(8443), saved));
        assert!(!allowed("https", "clicker.example.com", None, saved));
        assert!(!allowed("https", "clicker.example.com", Some(8443), SAVED));
        assert!(!allowed("https", "team.cloudflareaccess.com", Some(8443), SAVED));
    }

    #[test]
    fn blocks_everything_else() {
        for (scheme, host) in [
            ("http", "clicker.example.com"),
            ("https", "example.com"),
            ("https", "clicker.example.com.evil.example"),
            ("https", "cloudflareaccess.com.evil.example"),
            ("https", "evilcloudflareaccess.com"),
            ("http", "team.cloudflareaccess.com"),
            ("http", "tauri.localhost.evil.example"),
            ("file", ""),
            ("intent", "clicker.example.com"),
        ] {
            assert!(!allowed(scheme, host, None, SAVED), "{scheme}://{host}");
        }
    }

    #[test]
    fn opens_no_site_before_an_address_is_saved() {
        assert!(!allowed("https", "clicker.example.com", None, None));
        assert!(!allowed("https", "clicker.example.com", None, Some("")));
        assert!(!allowed("https", "team.cloudflareaccess.com", None, None));
    }
}
