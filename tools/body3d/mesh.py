# The moving body for the exercise demos: one skin with its bones, smaller than the
# source. Reads the sculpted skins (skin-m.bin, skin-f.bin) from the folder given.
#   python3 tools/body3d/mesh.py <folder> && writes public/body/<man|woman>-move-v1.bin
import sys,json,gzip,subprocess,numpy as np,fast_simplification as fs
from pathlib import Path
from scipy.spatial import cKDTree
root=Path(__file__).resolve().parents[2];src=Path(sys.argv[1])
bind=json.loads(subprocess.run(['npx','tsx',str(root/'tools/body3d/bind.ts')],cwd=root,capture_output=True,text=True,check=True).stdout)
for w,nm in(('m','man'),('f','woman')):
    raw=gzip.open(src/f'skin-{w}.bin').read();n=int.from_bytes(raw[:4],'little');T=json.loads(raw[4:4+n]);b0=-(-(4+n)//4)*4
    def A(k,c):
        o,l,t=T['b_'+k];return np.frombuffer(raw,np.dtype(t),l//np.dtype(t).itemsize,b0+o).reshape(-1,c)
    P=A('p',3);I=A('i',3).astype('i4');a,t=fs.simplify(P,I,target_count=44000);u,inv=np.unique(t,return_inverse=True);a=a[u];t=inv.reshape(-1,3)
    o=np.lexsort((a[:,0],np.round(a[:,2]/.02),np.round(a[:,1]/.02)));r=np.empty(len(o),int);r[o]=np.arange(len(o));a=a[o];t=r[t];t=t[np.argsort(t.min(1),kind='stable')]
    i=cKDTree(P).query(a)[1];lo=a.min(0);hi=a.max(0);q=np.round((a-lo)/(hi-lo)*65535).astype('<u2')
    h=json.dumps(dict(v=len(a),t=len(t),lo=[round(float(x),5) for x in lo],hi=[round(float(x),5) for x in hi],bones=bind[w]),separators=(',',':')).encode();h+=b' '*(-(4+len(h))%4)
    body=len(h).to_bytes(4,'little')+h+q.tobytes()+b'\0'*(-q.nbytes%4)+t.astype('<u2').tobytes()+b''.join(A(k,c)[i].tobytes() for k,c in(('n',3),('sn',3),('c',1),('pi',3),('pw',3),('si',4),('sw',4)))
    z=gzip.compress(body,9,mtime=0);(root/f'public/body/{nm}-move-v1.bin').write_bytes(z);print(nm,len(a),len(t),len(z))
