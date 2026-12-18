# Inside tools/isolated.sh's private network: add an interface with an address and a default route, so Chrome does not
# report navigator.onLine === false. With only loopback it does, and the game then shows its offline home screen: no
# friends link, no board row, no open rooms, and no counters sent (homeshift's room cases and loadorder fail for that alone).
#   tools/isolated.sh sh -c 'python3 tools/netup.py; node tests/serve.mjs & S=$!; sleep 1; node tests/homeshift.mjs; kill $S'
import socket, struct, fcntl
def attr(t, data): l = 4 + len(data); return struct.pack('HH', l, t) + data + b'\0' * ((4 - l % 4) % 4)
def nl(msgtype, flags, body):
    s = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 0); s.bind((0, 0))
    s.send(struct.pack('IHHII', 16 + len(body), msgtype, flags | 1 | 4, 1, 0) + body)
    r = s.recv(4096); err = struct.unpack('i', r[16:20])[0]; s.close()
    if err: raise OSError(-err, 'netlink')
name = b'd0'
for kind in (b'dummy', b'bridge', b'ifb', b'veth', b'vcan'):
    try: nl(16, 0x400 | 0x200, struct.pack('BxHiII', 0, 0, 0, 0, 0) + attr(3, name + b'\0') + attr(18, attr(1, kind))); print(kind); break  # RTM_NEWLINK
    except OSError as e: print(kind, e)
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
ifr = lambda payload: struct.pack('16s', name) + payload
addr = lambda ip: struct.pack('H2s4s8s', socket.AF_INET, b'\0\0', socket.inet_aton(ip), b'\0' * 8)
fcntl.ioctl(s, 0x8916, ifr(addr('10.9.0.1')))        # SIOCSIFADDR
fcntl.ioctl(s, 0x891c, ifr(addr('255.255.255.0')))   # SIOCSIFNETMASK
flags = struct.unpack('16sH14s', fcntl.ioctl(s, 0x8913, struct.pack('16sH14s', name, 0, b'')))[1]
fcntl.ioctl(s, 0x8914, struct.pack('16sH14s', name, flags | 1, b''))  # up
idx = socket.if_nametoindex('d0')
nl(24, 0x400 | 0x200, struct.pack('BBBBBBBBI', socket.AF_INET, 0, 0, 0, 254, 3, 0, 1, 0) + attr(5, socket.inet_aton('10.9.0.2')) + attr(4, struct.pack('I', idx)))  # RTM_NEWROUTE default via 10.9.0.2
print('net up')
