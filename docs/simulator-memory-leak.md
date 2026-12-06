# Simulator memory runaway (Dec 4 and Dec 6, 2026)

## What happened

The Debug build in the iOS Simulator grew by about 250 MB a minute, reaching
139 GB on Dec 4 before macOS killed it, and 6.8 GB on Dec 6 before it stopped.

## Cause

It is not a leak in the app's code. Three things together cause it:

1. **The Mac has automatic proxy discovery on** (Wi-Fi > Details > Proxies >
   "Auto proxy discovery"). `scutil --proxy` shows
   `ProxyAutoConfigURLString: http://wpad/wpad.dat`, and the host `wpad` does
   not exist. The Simulator uses the Mac's network settings.
2. **Metro was stopped while the Debug app was still open.** A Debug build
   keeps reconnecting to Metro (127.0.0.1:8081) about once a second.
3. Each failed attempt makes the networking code (CFNetwork) download
   `wpad.dat` to decide on a proxy. That download needs a proxy decision too,
   so it loops on itself and never finishes. The app log fills with
   `nw_endpoint_proxy_complete_resolve ... url: http://wpad/wpad.dat` and
   `Sending/Received CFNA PAC query`, hundreds of times per connection, and the
   connection numbers keep going up (C531, C532 ... C546). The stuck lookups pile
   up, so memory and CPU grow faster the longer it runs.

When Metro comes back, the growth stops at once. The memory already taken is
not given back. That is the flat 6.84 GB on Dec 6: the iPad screenshot session
started Metro again at 12:27.

Both times the app sat on the name and picture editor, but only because that
was the last screen open when Metro stopped. Every screen behaves the same.

## Who is affected

Only Debug builds in the Simulator on this Mac. Release builds (TestFlight and
the stores) include their JavaScript and never connect to Metro. A real phone
uses its own network settings, not the Mac's. Taking the game server down
with Metro still running did not start the growth.

## How it was checked (Dec 6)

Memory of the `liarspokerapp` process, sampled every 10 s:

| State | Memory |
|---|---|
| Home, game table, picture editor, Metro up | flat (about 1 MB/min while playing) |
| Game server stopped, Metro up | flat (2.5 min) |
| Metro stopped | starts climbing after about 40 s: 235 → 427 MB in 5 min, CPU about 20% |
| Metro started again | stops at once at 435 MB, CPU 0.1% |

## Avoiding it

- Turn off "Auto proxy discovery" for Wi-Fi when you don't need it. This is the real fix:
  `networksetup -setproxyautodiscovery Wi-Fi off` (back on with `on`).
- Otherwise, close the app in the Simulator (or shut the Simulator down)
  before stopping Metro or ending the session that runs it.
