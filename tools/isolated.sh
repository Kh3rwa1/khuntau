#!/bin/sh
# Run a command with its own loopback network, so several worktrees can each use ports 8791/8787 at once.
exec unshare -n sh -c 'python3 -c "
import socket,fcntl,struct
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
ifr=struct.pack(\"16sH14s\",b\"lo\",0,b\"\")
f=struct.unpack(\"16sH14s\",fcntl.ioctl(s,0x8913,ifr))[1]
fcntl.ioctl(s,0x8914,struct.pack(\"16sH14s\",b\"lo\",f|1,b\"\"))
"; exec "$@"' sh "$@"
