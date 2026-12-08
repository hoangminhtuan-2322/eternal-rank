import math
import unittest
import numpy as np
from PIL import Image, ImageDraw
from directional_preview import normalize_view, select_heading, composite_equipment, HEADINGS, ROOT, register_visible_pair

class DirectionalTests(unittest.TestCase):
    def test_root_registration_and_alpha(self):
        im=Image.new('RGBA',(170,420));d=ImageDraw.Draw(im);d.rectangle((55,12,115,400),fill=(80,120,90,255));im.putpixel((3,3),(20,20,20,1))
        out,m=normalize_view(im)
        self.assertEqual(out.size,(256,384));self.assertEqual(m['root'],ROOT)
        self.assertLessEqual(max(abs(a-b) for a,b in zip(ROOT,m['soleEstimate'])),.5)
        self.assertEqual(m['removedAlphaPixels'],1)
        a=np.asarray(out)[:,:,3];self.assertFalse(a[[0,-1],:].any());self.assertFalse(a[:,[0,-1]].any())
    def test_reject_clipped_or_disconnected(self):
        im=Image.new('RGBA',(170,420));d=ImageDraw.Draw(im);d.rectangle((55,0,115,400),fill=(1,2,3,255))
        with self.assertRaises(ValueError):normalize_view(im)
        d.rectangle((55,0,115,400),fill=(0,0,0,0));d.rectangle((15,10,65,400),fill=(1,2,3,255));d.rectangle((100,10,150,400),fill=(1,2,3,255))
        with self.assertRaises(ValueError):normalize_view(im)
    def test_pair_alignment_and_rejection(self):
        im=Image.new('RGBA',(256,384));d=ImageDraw.Draw(im);d.rectangle((70,30,180,370),fill=(4,5,6,255))
        out,m=register_visible_pair(im,[[80,350],[150,370]])
        self.assertEqual(m['shift'],[13,0]);self.assertEqual(m['rootEstimate'],[128,360]);self.assertEqual(out.getbbox(),(83,30,194,371))
        for marks in [[[1,1],[2,2]],[[10,350],[20,370]],[[80,350],[150,370]]]:
            with self.assertRaises(ValueError):register_visible_pair(im,marks,target=(128,383))
    def test_all_sectors_and_wrap(self):
        for i,h in enumerate(HEADINGS):
            for wrap in [-2*math.pi,0,2*math.pi]:self.assertEqual(select_heading(i*math.pi/4+wrap),h)
        with self.assertRaises(ValueError):select_heading(float('nan'))
    def test_hysteresis_boundary(self):
        current='S'
        for i in range(60):
            current=select_heading(math.radians(22.5+(-1)**i*3),current);self.assertEqual(current,'S')
        self.assertEqual(select_heading(math.radians(29),current),'SE')
        self.assertEqual(select_heading(math.radians(20),'SE'),'SE')
    def test_real_layer_order_and_alpha(self):
        b=Image.new('RGBA',(3,1),(255,0,0,128));g=Image.new('RGBA',(3,1),(0,255,0,255));mask=np.array([[True,False,True]])
        out=composite_equipment(b,g,mask)
        self.assertEqual(out.getpixel((0,0)),Image.alpha_composite(g,b).getpixel((0,0)))
        self.assertEqual(out.getpixel((1,0)),(0,255,0,255))
        with self.assertRaises(ValueError):composite_equipment(b,g,np.zeros((1,3),dtype=np.uint8))
        transparent=Image.new('RGBA',b.size);self.assertEqual(composite_equipment(b,transparent,mask).tobytes(),b.tobytes())

if __name__=='__main__': unittest.main()
