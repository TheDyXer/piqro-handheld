// noodle: a snake-style game for piqro; eat the red dots, don't hit the walls or yourself
// the d-pad steers, a starts
// piqro works maths out right to left with no precedence, so mixed expressions are bracketed

// shortcut: piqro has no clock, so time is counted in frames; T = frames per 1/60 s.
// measure it per device (tools/fps.mjs) and lower it on slower ones (phones, the Pico)
var T = 1300
var U = 1 / T

var D[] = { '0', '1', '2', '3', '4', '5', '6', '7', '8', '9' }
// the board is 20 x 24 cells of 12 pixels; the body is a ring of cells, head at SX[HD], SY[HD]
var SX[480]
var SY[480]
var O[480]     // 1 = the body is on this cell
var HD = 0
var LEN = 0
var DX = 1     // the direction of the last step
var DY = 0
var NX = 1     // the direction the d-pad asks for
var NY = 0
var FX = 0     // food
var FY = 0
var F = 0      // ticks since the last step
var G = 8      // ticks per step
var ST = 0     // 0 = waiting to start, 1 = playing
var KA = 0     // a was held last frame
var R = 1      // random state
var SC = 0

define rnd(m)
{
	R = ((R * 75) + 74) % 65537
	return R % m
}

define food()
{
	var k = 1
	repeat until k == 0
	{
		FX = rnd(20)
		FY = rnd(24)
		k = O[FX + (FY * 20)]
	}
}

define start()
{
	var i = 480
	repeat until i < 1
	{
		i -= 1
		O[i] = 0
	}
	LEN = 3
	HD = 2
	i = 3
	repeat until i < 1
	{
		i -= 1
		SX[i] = 8 + i
		SY[i] = 12
		O[(8 + i) + 240] = 1
	}
	DX = 1
	DY = 0
	NX = 1
	NY = 0
	F = 0
	G = 8
	SC = 0
	ST = 1
	food()
}

define step()
{
	DX = NX
	DY = NY
	var x = SX[HD] + DX
	var y = SY[HD] + DY
	var e = (x == FX) && (y == FY)
	if e == false
	{
		// the tail moves on, so its cell is free before the head arrives
		var t = (HD + (481 - LEN)) % 480
		O[SX[t] + (SY[t] * 20)] = 0
	}
	if (x < 0) || ((x > 19) || ((y < 0) || (y > 23)))
	{
		ST = 0
	}
	else if O[x + (y * 20)]
	{
		ST = 0
	}
	else
	{
		HD = (HD + 1) % 480
		SX[HD] = x
		SY[HD] = y
		O[x + (y * 20)] = 1
		if e
		{
			LEN += 1
			SC += 1
			if G > 3
			{
				G -= 0.25
			}
			food()
		}
	}
}

// six digits, right aligned
define num(y, v)
{
	var x = 224
	repeat until x < 184
	{
		text(x, y, 1, D[v % 10])
		v = floor(v / 10)
		x -= 8
	}
}

forever
{
	if ST
	{
		// steer, but never straight back into the neck
		if left_key()
		{
			if DX == 0
			{
				NX = 0 - 1
				NY = 0
			}
		}
		if right_key()
		{
			if DX == 0
			{
				NX = 1
				NY = 0
			}
		}
		if up_key()
		{
			if DY == 0
			{
				NX = 0
				NY = 0 - 1
			}
		}
		if down_key()
		{
			if DY == 0
			{
				NX = 0
				NY = 1
			}
		}
		F += U
		repeat until (F < G) || (ST == 0)
		{
			F -= G
			step()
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
			start()
		}
	}
	KA = a

	back(8)
	clear()
	fore(0)
	fill_rect(0, 0, 240, 32)
	if LEN
	{
		fore(224)
		fill_rect(1 + (FX * 12), 33 + (FY * 12), 10, 10)
	}
	var i = LEN
	repeat until i < 1
	{
		i -= 1
		var t = (HD + (480 - i)) % 480
		fore(28)
		if i == 0
		{
			fore(252)
		}
		fill_rect(1 + (SX[t] * 12), 33 + (SY[t] * 12), 10, 10)
	}
	fore(255)
	text(6, 8, 2, 'NOODLE')
	num(12, SC)
	if ST == 0
	{
		fore(0)
		fill_rect(40, 150, 160, 32)
		fore(255)
		text(64, 158, 2, 'PRESS A')
	}
	present()
}
