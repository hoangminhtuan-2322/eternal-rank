import unittest
import numpy as np
from skeletal_mesh import warp_mesh, warp_proportional_mesh, deform

class ProportionalMeshTests(unittest.TestCase):
    def setUp(self):
        self.source=np.array([[32,12],[32,50],[32,90]],float)
        self.image=np.zeros((112,64,4),np.uint8)
        self.image[9:100,22:43]=[83,122,50,255]
    def test_neutral_and_integer_translation(self):
        out,_=warp_proportional_mesh(self.image,self.source,self.source)
        np.testing.assert_array_equal(out,self.image)
        out,_=warp_proportional_mesh(self.image,self.source,self.source+[3,4]); expected=np.zeros_like(self.image);expected[4:,3:]=self.image[:-4,:-3]
        np.testing.assert_array_equal(out,expected)
    def test_pivots_and_continuity(self):
        target=np.array([[35,15],[39,50],[32,91]],float)
        blend=.48*np.min(np.diff(self.source[:,1]))
        np.testing.assert_allclose(deform(self.source,self.source,target,blend),target,atol=1e-9)
        for y in [50-blend,50,50+blend,90-blend,90,90+blend]:
            points=deform([[40,y-1e-5],[40,y+1e-5]],self.source,target,blend)
            self.assertLess(np.linalg.norm(points[1]-points[0]),1e-3)
    def test_fold_recovery_and_unrecoverable(self):
        target=np.array([[32,12],[44,44],[30,70]],float)
        # Stronger bend still maps every registered pivot; inversion gate is retained.
        out,metrics=warp_proportional_mesh(self.image,self.source,target)
        self.assertIsNotNone(out);self.assertGreater(metrics['minAreaRatio'],.02)
        out,_=warp_proportional_mesh(self.image,self.source,[[32,12],[32,50],[32,13]])
        self.assertIsNone(out)
        for bad in [[[0,0]],[[1,0],[1,0],[1,1]],[[0,0],[0,float('nan')],[1,2]]]:
            with self.assertRaises(ValueError):warp_proportional_mesh(self.image,bad,target)

if __name__=='__main__':unittest.main()
