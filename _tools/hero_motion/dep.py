import onnxruntime as o,cv2,numpy as np
s=o.InferenceSession('d.onnx',providers=['CPUExecutionProvider']);i=s.get_inputs()[0];print(i.shape,[x.shape for x in s.get_outputs()])
r=[]
for n in('h_gift9','h_duo','full_col','h_col','choc','h_spray'):
  a=cv2.imread(n+'.png');x=cv2.resize(a,(686,518),interpolation=cv2.INTER_CUBIC)[:,:,::-1]/255.;x=((x-[.485,.456,.406])/[.229,.224,.225]).transpose(2,0,1)[None].astype(np.float32)
  try:d=s.run(None,{i.name:x})[0].squeeze()
  except Exception as e:
    x=cv2.resize(a,(518,518),interpolation=cv2.INTER_CUBIC)[:,:,::-1]/255.;x=((x-[.485,.456,.406])/[.229,.224,.225]).transpose(2,0,1)[None].astype(np.float32);d=s.run(None,{i.name:x})[0].squeeze()
  d=(d-d.min())/(d.max()-d.min());d=cv2.resize(d,(960,720),interpolation=cv2.INTER_CUBIC).clip(0,1);np.save('D_'+n,d.astype(np.float32));r.append((cv2.resize(d,(480,360))*255).astype(np.uint8))
cv2.imwrite('dd.jpg',np.vstack([np.hstack(r[:3]),np.hstack(r[3:])]))
