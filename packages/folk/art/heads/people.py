"""
Who the twelve are, by their bones: how each differs from the plain face (`sculpt.MAN`, `sculpt.WOMAN`), clay of its own, and what a
life has pushed out of its place
"""
from meld import blob, rope
from heads.sculpt import Face

FACES = dict(
	# Orsen: long, tired, kept awake for thirty years. The nose was broken once and set by himself
	tidesworn=dict(
		skull_wide=.288, crown=1.02, forehead=.235, temple=.75, face_wide=.232, brow_out=.050, brow_high=.588, brow_drop=.022, brow_reach=.012,
		eye_apart=.134, eye_high=.514, eye_wide=.066, eye_top=.021, eye_low=.018, eye_tilt=.004, eye_deep=-.018, fold=1.6,
		nose_long=.030, nose_out=.012, nose_hump=.020, nose_wide=.047, nose_bridge=.027, nose_tip=.043, nose_droop=.008, cheek_high=.008, cheek_out=.006,
			hollow=1.5, fold_deep=1.4,
		mouth_high=.196, mouth_wide=.092, lip_top=.011, lip_low=.017, mouth_curl=-.008, jaw_wide=.176, jaw_high=.190, chin_long=.020, chin_out=.010,
			chin_wide=.046,
		more=((rope([(.105, .438, .285), (.150, .428, .275), (.195, .445, .240)], [.010, .014, .008]), .020, 1),),
		push=((0, .430, .050, (.020, 0, 0)), (0, .335, .050, (-.012, 0, 0)), (.14, .600, .070, (0, -.010, 0)), (.09, .196, .050, (0, -.006, 0)))),
	# Vaela: drowned young. Eyes too far apart and too wide, a small mouth that has forgotten to shut
	krakenbride=dict(
		cheek_out=.008, woman=True, skull_wide=.302, forehead=.262, forehead_out=.014, temple=.0, face_wide=.236, brow_out=.012, brow_high=.622,
		eye_apart=.158, eye_high=.488, eye_wide=.080, eye_top=.048, eye_low=.027, eye_tilt=.006, eye_peak=-.05, eye_deep=.000, socket=.9,
		nose_long=-.008, nose_out=-.020, nose_wide=.032, nose_bridge=.017, nose_tip=.027, wing=.016, nose_root=-.012, cheek_high=.012, cheek_wide=.006,
			hollow=.6, fold_deep=.0,
		mouth_high=.202, mouth_wide=.078, lip_top=.021, lip_low=.027, mouth_open=.012, mouth_curl=-.006, bow=1.5, jaw_wide=.150, jaw_high=.235,
			chin_wide=.012, chin_round=.046, chin_long=.0),
	# Harrow: wide, beaten flat by weather, one eye gone white and half a grin
	whalebane=dict(
		skull_wide=.312, crown=.985, forehead=.262, face_wide=.276, brow_out=.050, brow_high=.578, brow_drop=.014, brow_reach=.016,
		eye_apart=.146, eye_wide=.062, eye_top=.032, eye_low=.020, eye_deep=-.012, nose_long=-.006, nose_out=.014, nose_wide=.058, nose_bridge=.033,
			nose_tip=.050, nose_hump=.006, wing=.032,
		cheek_wide=.014, cheek_out=.014, cheek_high=-.006, hollow=.5, fold_deep=1.4, mouth_high=.214, mouth_wide=.116, lip_top=.012, lip_low=.018,
			mouth_open=.016, mouth_curl=.006,
		jaw_wide=.216, jaw_high=.190, chin_wide=.066, chin_round=.080, chin_out=.022, cleft=1.0, lids=(1.0, .62),
		push=((0, .455, .045, (-.022, 0, -.004)), (0, .350, .050, (.012, 0, 0)), (.105, .215, .055, (.006, .024, 0)), (.16, .330, .070, (0, .012, .008)),
			(-.14, .590, .060, (0, -.012, 0)))),
	# Ashka: a square jaw, cheeks that have gone without, a brow like a lintel, eyes narrowed at the wind for thirty winters, a mouth that has given orders
	cinderhart=dict(
		woman=True, skull_wide=.290, forehead=.244, temple=.80, face_wide=.238, brow_out=.044, brow_high=.578, brow_reach=.014, brow_drop=-.004,
		eye_apart=.136, eye_high=.498, eye_wide=.066, eye_top=.030, eye_low=.020, eye_tilt=.012, eye_peak=-.20, eye_deep=-.010, fold=1.5,
		nose_long=.014, nose_out=.012, nose_hump=.014, nose_wide=.038, nose_bridge=.024, nose_tip=.034, nose_root=.008, nose_droop=.006,
		cheek_high=.014, cheek_wide=.018, cheek_out=.018, hollow=1.75, fold_deep=.85, mouth_high=.204, mouth_wide=.092, lip_top=.0140, lip_low=.0205,
			mouth_curl=-.014, bow=.4, jaw_wide=.176, jaw_high=.186, jaw_thick=.050, chin_wide=.040, chin_round=.056, chin_out=.012,
		push=((-.10, .235, .045, (0, -.007, 0)), (0, .425, .045, (.007, 0, 0)))),
	# Oma: a broad old face that has fallen in, heavy lids, a mouth shut on what it knows
	glazemother=dict(
		woman=True, skull_wide=.300, crown=.970, forehead=.262, face_wide=.270, face_deep=.008, brow_out=.034, brow_high=.602, brow_drop=.018,
		eye_apart=.140, eye_high=.498, eye_wide=.060, eye_top=.024, eye_low=.017, eye_tilt=-.010, eye_peak=.0, fold=1.8, nose_long=.006, nose_out=.006,
			nose_wide=.048, nose_bridge=.024, nose_tip=.041, wing=.026,
		cheek_wide=.016, cheek_high=-.006, cheek_out=.018, hollow=1.0, fold_deep=1.6, mouth_high=.212, mouth_wide=.082, lip_top=.010, lip_low=.015,
			mouth_curl=-.012, jaw_wide=.196, jaw_high=.150, jaw_thick=.074, chin_wide=.030, chin_round=.054, neck=.165,
		more=((blob((.185, .165, .150), (.060, .070, .070)), .07, 1),
			(blob((0, -.010, .130), (.140, .045, .130)), .06, 1),
			(rope([(.100, .440, .285), (.145, .426, .278), (.190, .440, .245)], [.010, .015, .008]), .018, 1))),
	# Fusewick: a lamp with teeth in it
	fusewick=dict(
		skull_wide=.330, crown=.930, skull_back=.350, forehead=.300, forehead_out=-.030, temple=.6, face_wide=.300, brow_out=.066, brow_high=.620,
			brow_drop=-.040, brow_reach=.032,
		eye_apart=.158, eye_high=.520, eye_wide=.080, eye_top=.046, eye_low=.034, eye_tilt=.050, eye_deep=-.010, socket=1.3, nose_long=-.050,
			nose_out=-.006, nose_wide=.060, nose_bridge=.036, nose_tip=.040, nose_droop=-.012, wing=.038,
		cheek_wide=.040, cheek_high=-.010, cheek_out=.030, hollow=.7, fold_deep=1.0, mouth_high=.196, mouth_wide=.205, lip_top=.011, lip_low=.013,
			mouth_open=.080, mouth_curl=.075, mouth_out=.004, bow=.0,
		jaw_wide=.226, jaw_high=.190, jaw_thick=.056, chin_wide=.012, chin_round=.052, chin_out=.040, chin_long=.030),
	# Torrun: as wide as a door, the wind in every line of him
	stormshepherd=dict(
		skull_wide=.316, crown=.985, forehead=.280, temple=.1, face_wide=.292, brow_out=.054, brow_high=.574, brow_drop=.004, brow_reach=.018,
		eye_apart=.156, eye_high=.494, eye_wide=.063, eye_top=.019, eye_low=.013, eye_tilt=.018, eye_deep=-.020, nose_long=-.004, nose_out=.006,
			nose_wide=.060, nose_bridge=.036, nose_tip=.046, wing=.034, nose_root=.012,
		cheek_wide=.030, cheek_high=.006, cheek_out=.018, hollow=.55, fold_deep=.7, mouth_high=.206, mouth_wide=.114, lip_top=.013, lip_low=.022,
			mouth_curl=-.006, jaw_wide=.240, jaw_high=.180, jaw_thick=.066, chin_wide=.078, chin_round=.082, chin_out=.024),
	# Ilka: nothing on her that is not needed to see far
	skyquiver=dict(
		woman=True, skull_wide=.282, skull_back=.395, forehead=.222, forehead_out=-.010, temple=.6, face_wide=.222, face_deep=.016, brow_out=.030,
			brow_high=.592, brow_drop=-.018, brow_reach=.008,
		eye_apart=.133, eye_high=.506, eye_wide=.073, eye_top=.032, eye_low=.018, eye_tilt=.034, eye_peak=-.35, nose_long=.014, nose_out=.014,
			nose_hump=.024, nose_wide=.032, nose_bridge=.021, nose_tip=.030, nose_droop=.010, wing=.018,
		cheek_high=.024, cheek_wide=.012, cheek_out=.012, hollow=.9, mouth_high=.200, mouth_wide=.084, lip_top=.013, lip_low=.020, mouth_curl=.002,
			jaw_wide=.156, jaw_high=.222, chin_wide=.018, chin_round=.050, chin_out=.018, chin_long=.012),
	# Bram: older than the paths, and as much ram as man from the brow to the lip
	herdfather=dict(
		skull_wide=.306, crown=.975, forehead=.262, forehead_out=.020, temple=.5, face_wide=.256, face_deep=.020, brow_out=.056, brow_high=.592,
			brow_drop=.034, brow_reach=.002,
		eye_apart=.176, eye_high=.500, eye_wide=.062, eye_top=.028, eye_low=.022, eye_tilt=-.022, eye_deep=-.022, fold=1.4, nose_long=.040, nose_out=.018,
			nose_hump=.040, nose_root=.036, nose_wide=.064, nose_bridge=.058, nose_tip=.056, nose_droop=.006, wing=.036,
		cheek_wide=.008, cheek_high=.014, hollow=1.1, fold_deep=.8, mouth_high=.186, mouth_wide=.106, lip_top=.018, lip_low=.018, mouth_curl=-.014,
			mouth_out=.026, bow=2.2, jaw_wide=.190, jaw_high=.205, chin_wide=.050, chin_round=.066, chin_out=.004,
		more=((rope([(0, .600, .305), (0, .470, .350), (0, .330, .385)], [.052, .060, .062]), .05, 1),)),
	# Sylie: all eyes
	palewing=dict(
		cheek_wide=.004, woman=True, skull_wide=.302, crown=.995, forehead=.262, forehead_out=.014, temple=.15, face_wide=.238, brow_out=.020, brow_high=.624,
		eye_apart=.147, eye_high=.494, eye_wide=.081, eye_top=.044, eye_low=.026, eye_tilt=.022, eye_peak=.02, eye_deep=-.004, socket=.85, nose_long=-.006,
			nose_out=-.012, nose_wide=.031, nose_bridge=.018, nose_tip=.027, nose_droop=.0, wing=.015, nose_root=-.008,
		cheek_high=.014, cheek_out=.012, hollow=.55, fold_deep=.10, mouth_high=.202, mouth_wide=.079, lip_top=.015, lip_low=.021, mouth_curl=-.002, bow=1.2, corners=.12,
			jaw_wide=.158, jaw_high=.218, chin_wide=.014, chin_round=.047, chin_long=.004),
	# Vesh: cheekbones to cut yourself on, and more eyes than she shows at first
	silkreaver=dict(
		woman=True, skull_wide=.288, skull_back=.410, crown=1.01, forehead=.242, forehead_out=.010, temple=.7, face_wide=.224, brow_out=.026,
			brow_high=.590, brow_drop=-.040, brow_reach=.008,
		eye_apart=.144, eye_high=.498, eye_wide=.083, eye_top=.034, eye_low=.020, eye_tilt=.060, eye_peak=-.10, nose_long=.006, nose_out=-.004,
			nose_wide=.027, nose_bridge=.017, nose_tip=.023, wing=.014,
		cheek_high=.034, cheek_wide=.024, cheek_out=.020, hollow=1.5, mouth_high=.206, mouth_wide=.108, lip_top=.0145, lip_low=.018, mouth_curl=.016,
			bow=1.3, corners=.35, jaw_wide=.146, jaw_high=.232, chin_wide=.008, chin_round=.040, chin_long=.014, chin_out=.022),
	# Malcor: long, fine and amused, what there is of him under the mask
	duskregent=dict(
		skull_wide=.288, skull_back=.400, crown=1.05, forehead=.232, temple=1.2, face_wide=.220, brow_out=.044, brow_high=.606, brow_drop=.012, brow_reach=.010,
		eye_apart=.140, eye_high=.508, eye_wide=.080, eye_top=.036, eye_low=.025, eye_tilt=.006, eye_peak=-.1, eye_deep=-.016, fold=1.8, socket=1.25, nose_long=.034,
			nose_out=.010, nose_hump=.016, nose_wide=.032, nose_bridge=.018, nose_tip=.028, nose_droop=.014, wing=.018,
		cheek_high=.026, cheek_wide=.018, cheek_out=.018, hollow=2.1, fold_deep=1.3, mouth_high=.184, mouth_wide=.086, lip_top=.0055, lip_low=.0085,
			mouth_curl=-.010, bow=.9, corners=.12, jaw_wide=.150, jaw_high=.200, jaw_thick=.042, chin_wide=.016, chin_round=.046, chin_long=.040, chin_out=.018),
)


def face_of(name, at=(0, 0, 0), h=1.0): return Face(at, h, **FACES[name])
