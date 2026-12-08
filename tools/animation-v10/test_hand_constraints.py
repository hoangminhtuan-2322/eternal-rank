import unittest
import numpy as np
from hand_constraints import hand_controls

class HandConstraintTests(unittest.TestCase):
    def setUp(self):
        self.mask=np.zeros((64,64),np.uint8)
        self.mask[30:50,23:38]=255
        self.e=[30,10]; self.w=[30,33]
    def test_visible_controls_disjoint_from_probes(self):
        a,b,h,t=hand_controls(self.mask,self.e,self.w,self.e,self.w)
        self.assertGreaterEqual(len(a),3)
        self.assertGreater(len(h),0)
        self.assertTrue(all(self.mask[y,x]>200 for x,y in a))
        self.assertFalse(set(map(tuple,a))&set(map(tuple,h)))
        np.testing.assert_allclose(a,b,atol=1e-10)
        np.testing.assert_allclose(h,t,atol=1e-10)
    def test_rigid_rotation_without_scaling(self):
        a,b,h,t=hand_controls(self.mask,self.e,self.w,[10,33],[50,33])
        for p,q in [(a,b),(h,t)]:
            expected=np.c_[p[:,1]-33,30-p[:,0]]+[50,33]
            np.testing.assert_allclose(q,expected,atol=1e-10)
    def test_invalid_or_occluded_hand(self):
        for mask,e,w,pe,pw in [(self.mask,self.e,self.e,self.e,self.w),(np.zeros_like(self.mask),self.e,self.w,self.e,self.w),(self.mask,self.e,self.w,[float('nan'),0],self.w)]:
            with self.assertRaises(ValueError):hand_controls(mask,e,w,pe,pw)

if __name__=='__main__':unittest.main()
