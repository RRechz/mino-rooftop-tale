use std::net::{IpAddr, Ipv4Addr, SocketAddr, ToSocketAddrs, UdpSocket};

fn is_usable_lan_ipv4(ip: Ipv4Addr) -> bool {
    !ip.is_loopback()
        && !ip.is_unspecified()
        && !ip.is_link_local()
        && !ip.is_multicast()
        && !ip.is_broadcast()
}

fn push_unique_ip(ips: &mut Vec<String>, ip: Ipv4Addr) {
    if !is_usable_lan_ipv4(ip) {
        return;
    }
    let formatted = ip.to_string();
    if !ips.contains(&formatted) {
        ips.push(formatted);
    }
}

/// Returns local IPv4 addresses for this Windows/desktop machine so the LAN Co-op
/// host panel can immediately display the address other players on the same Wi-Fi connect to.
#[tauri::command]
fn get_local_lan_ips() -> Vec<String> {
    let mut ips: Vec<String> = Vec::new();

    // 1. Probe outbound routing table via unconnected-packet UDP connect (sends zero packets).
    // Putting the primary default-route LAN IPv4 first gives the best UX for Wi-Fi Co-op.
    let probe_targets = [
        "192.168.1.1:80",
        "192.168.0.1:80",
        "10.0.0.1:80",
        "172.16.0.1:80",
        "1.1.1.1:80",
    ];
    for target in probe_targets {
        if let Ok(socket) = UdpSocket::bind("0.0.0.0:0") {
            if socket.connect(target).is_ok() {
                if let Ok(SocketAddr::V4(v4)) = socket.local_addr() {
                    push_unique_ip(&mut ips, *v4.ip());
                }
            }
        }
    }

    // 2. Enumerate additional local interface IPv4s via OS hostname resolution.
    let host_candidates = [
        std::env::var("COMPUTERNAME").ok(),
        std::env::var("HOSTNAME").ok(),
    ];
    for host in host_candidates.into_iter().flatten() {
        let trimmed = host.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(addrs) = (trimmed, 0u16).to_socket_addrs() {
            for addr in addrs {
                if let IpAddr::V4(v4) = addr.ip() {
                    push_unique_ip(&mut ips, v4);
                }
            }
        }
    }

    if ips.is_empty() {
        ips.push("127.0.0.1".to_string());
    }

    ips
}

/// Toggles native borderless fullscreen on the active MINO window and returns the new state.
#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) -> Result<bool, String> {
    let currently_fullscreen = window.is_fullscreen().map_err(|err| err.to_string())?;
    let next_state = !currently_fullscreen;
    window
        .set_fullscreen(next_state)
        .map_err(|err| err.to_string())?;
    Ok(next_state)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_local_lan_ips,
            toggle_fullscreen
        ])
        .run(tauri::generate_context!())
        .expect("error while running MINO: Rooftop Tale");
}
