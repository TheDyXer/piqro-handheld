// rally: a paddle-and-ball game for piqro, you (bottom) against the console (top)
// left/right move, a starts; first to 7 points wins
// piqro works maths out right to left with no precedence, so mixed expressions are bracketed

// shortcut: piqro has no clock, so time is counted in frames; T = frames per 1/60 s.
// measure it per device (tools/fps.mjs) and lower it on slower ones (phones, the Pico)
var T = 3600
var U = 1 / T

var D[] = { '0', '1', '2', '3', '4', '5', '6', '7', '8', '9' }
var X = 120    // your paddle (centre)
var CX = 120   // the console's paddle
var BX = 120   // ball
var BY = 160
var VX = 0     // ball speed in pixels per tick
var VY = 0
var W = 0      // ticks left before the ball moves again
var P = 0      // your points
var C = 0      // the console's points
var ST = 0     // 0 = waiting to start, 1 = playing
var KA = 0     // a was held last frame
var R = 1      // random state

define serve(v)
{
	R = ((R * 75) + 74) % 65537
	BX = 120
	BY = 160
	VX = (R % 4) - 1.5
	VY = v
	W = 45
}

forever
{
	if ST
	{
		X += (right_key() - left_key()) * (5 * U)
		if X < 24
		{
			X = 24
		}
		if X > 216
		{
			X = 216
		}

		// the console follows the ball when it comes its way, a bit slower than the ball can go
		var t = 120
		if VY < 0
		{
			t = BX
		}
		var m = 2.4 * U
		var d = t - CX
		if d > m
		{
			d = m
		}
		if d < (0 - m)
		{
			d = 0 - m
		}
		CX += d

		if W > 0
		{
			W -= U
		}
		else
		{
			BX += VX * U
			var y = BY + (VY * U)
			if BX < 4
			{
				BX = 4
				VX = abs(VX)
			}
			if BX > 236
			{
				BX = 236
				VX = 0 - abs(VX)
			}
			// paddles are checked as a line the ball crosses, so a big step (slow devices) can't skip them
			if VY > 0
			{
				if (BY < 296) && (y > 295)
				{
					if abs(BX - X) < 28
					{
						y = 295
						VY = 0 - (VY * 1.07)
						VX += (BX - X) / 8
					}
				}
			}
			if VY < 0
			{
				if (BY > 24) && (y < 25)
				{
					if abs(BX - CX) < 28
					{
						y = 25
						VY = 0 - (VY * 1.07)
						VX += (BX - CX) / 8
					}
				}
			}
			if VX > 5
			{
				VX = 5
			}
			if VX < (0 - 5)
			{
				VX = 0 - 5
			}
			if VY > 8
			{
				VY = 8
			}
			if VY < (0 - 8)
			{
				VY = 0 - 8
			}
			BY = y
			if BY > 330
			{
				C += 1
				serve(3)
			}
			if BY < (0 - 10)
			{
				P += 1
				serve(0 - 3)
			}
			if (P == 7) || (C == 7)
			{
				ST = 0
			}
		}
	}
	else
	{
		R += 1
	}

	var a = a_key()
	if a > KA
	{
		if ST == 0
		{
			P = 0
			C = 0
			X = 120
			CX = 120
			ST = 1
			serve(3)
		}
	}
	KA = a

	// piqro colours are (r << 5) | (g << 3) | b: 16 = dark green, 56 = light green
	back(16)
	clear()
	fore(56)
	var i = 0
	repeat until i > 239
	{
		fill_rect(i, 159, 8, 2)
		i += 16
	}
	fore(224)
	fill_rect(CX - 24, 14, 48, 6)
	fore(252)
	fill_rect(X - 24, 300, 48, 6)
	fore(255)
	text(8, 132, 2, D[C])
	text(8, 172, 2, D[P])
	if ST
	{
		fill_rect(BX - 4, BY - 4, 8, 8)
	}
	else
	{
		fore(0)
		fill_rect(40, 136, 160, 48)
		fore(255)
		if P == 7
		{
			text(64, 144, 2, 'YOU WIN')
		}
		else if C == 7
		{
			text(56, 144, 2, 'YOU LOSE')
		}
		else
		{
			text(80, 144, 2, 'RALLY')
		}
		text(92, 168, 1, 'PRESS A')
	}
	present()
}
