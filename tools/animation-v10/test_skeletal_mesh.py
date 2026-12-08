import unittest
import numpy as np
from skeletal_mesh import deform, grid, warp_mesh

class MeshTests(unittest.TestCase):
    def setUp(self):
        self.source=np.array([[32,12],[32,50],[32,90]],float)
        self.target=np.array([[35,15],[39,50],[32,91]],float)
        self.image=np.zeros((112,64,4),np.uint8)
        self.image[9:100,22:43]=[83,122,50,255]
    def test_registered_joint_positions(self):
        np.testing.assert_allclose(deform(self.source,self.source,self.target),self.target,atol=1e-9)
    def test_continuous_joint_blend(self):
        for y in [38,50,62,78,90,102]:
            p=deform([[40,y-1e-5],[40,y+1e-5]],self.source,self.target)
            self.assertLess(np.linalg.norm(p[1]-p[0]),1e-3)
    def test_neutral_exact_and_translation(self):
        out,m=warp_mesh(self.image,self.source,self.source)
        np.testing.assert_array_equal(out,self.image)
        out,m=warp_mesh(self.image,self.source,self.source+[3,4]); expected=np.zeros_like(self.image);expected[4:,3:]=self.image[:-4,:-3]
        np.testing.assert_array_equal(out,expected)
    def test_nonzero_deformation(self):
        out,m=warp_mesh(self.image,self.source,self.target)
        self.assertIsNotNone(out);self.assertGreater(m['minAreaRatio'],.02)
        self.assertTrue(np.all(out[49:52,38:41,3]==255))
    def test_invalid_or_folded(self):
        with self.assertRaises(ValueError):deform([[0,0]],self.source,self.source,blend=30)
        out,m=warp_mesh(self.image,self.source,[[32,12],[32,50],[32,13]])
        self.assertIsNone(out)

if __name__=='__main__': unittest.main()
