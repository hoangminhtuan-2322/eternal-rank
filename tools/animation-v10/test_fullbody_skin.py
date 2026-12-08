import unittest
import numpy as np
from fullbody_skin import fullbody_geometry, warp_fullbody

class FullbodyTests(unittest.TestCase):
    def setUp(self):
        self.image=np.zeros((112,64,4),np.uint8)
        self.image[9:100,12:53]=[83,122,50,255]
        self.points=np.array([[20,20],[44,20],[32,50],[20,90],[44,90]],float)
    def test_neutral_and_translation(self):
        out,_=warp_fullbody(self.image,self.points,self.points)
        np.testing.assert_array_equal(out,self.image)
        out,_=warp_fullbody(self.image,self.points,self.points+[3,4]); expected=np.zeros_like(self.image);expected[4:,3:]=self.image[:-4,:-3]
        np.testing.assert_array_equal(out,expected)
    def test_registered_controls_and_shared_edges(self):
        target=self.points+[[0,1],[1,2],[2,0],[-1,2],[2,-1]]
        geometry,m=fullbody_geometry(self.image,self.points,target)
        self.assertIsNotNone(geometry);self.assertLess(m['maxControlError'],1e-6);self.assertGreater(m['minAreaRatio'],.02)
        v,q,t=geometry
        for a,b in zip(self.points,target):
            match=np.where(np.all(v==a,axis=1))[0];self.assertEqual(len(match),1);np.testing.assert_allclose(q[match[0]],b,atol=1e-6)
    def test_reject_fold_and_bad_controls(self):
        target=self.points.copy();target[:,0]=64-target[:,0]
        out,m=warp_fullbody(self.image,self.points,target)
        self.assertIsNone(out);self.assertLessEqual(m['minAreaRatio'],.02)
        for source in [self.points[[0,0,2,3,4]],np.array([[20,20],[21,21],[22,22]]),self.points+1000]:
            with self.assertRaises(ValueError):fullbody_geometry(self.image,source,source)

if __name__=='__main__':unittest.main()
