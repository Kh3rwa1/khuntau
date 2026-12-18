# Inside the isolated shell there is only loopback, and Chrome then says navigator.onLine === false.
# Give the namespace one more interface with an address (a tun device nobody uses), keep it open, run the command.
import fcntl, os, socket, struct, subprocess, sys
fd = os.open('/dev/net/tun', os.O_RDWR)
fcntl.ioctl(fd, 0x400454ca, struct.pack('16sH', b'eth9', 0x0002 | 0x1000))  # TUNSETIFF, IFF_TAP|IFF_NO_PI (Chrome does not count an interface named tun*)
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
addr = struct.pack('16sH2s4s8s', b'eth9', socket.AF_INET, b'\0\0', socket.inet_aton('10.99.0.1'), b'\0' * 8)
fcntl.ioctl(s, 0x8916, addr)  # SIOCSIFADDR
fl = struct.unpack('16sH14s', fcntl.ioctl(s, 0x8913, struct.pack('16sH14s', b'eth9', 0, b'')))[1]
fcntl.ioctl(s, 0x8914, struct.pack('16sH14s', b'eth9', fl | 1 | 0x40, b''))  # up, running
sys.exit(subprocess.call(sys.argv[1:], pass_fds=[fd]))
