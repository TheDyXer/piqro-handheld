// blockfall: a small falling-block game for piqro
// left/right move, up or a rotates, down drops faster, b drops at once, a starts
// piqro works maths out right to left with no precedence, so mixed expressions are bracketed

// shortcut: piqro has no clock, so time is counted in frames; T = frames per 1/60 s,
// measured at ~400 on a desktop browser. lower it on slower devices (phones, the Pico)
var T = 400
var U = 1 / T

var B[200]     // the well, 10 x 20: 0 = empty, else a colour byte
// pieces I O T S Z J L: colour byte, then 4 cells as hex digits (x + 4y)
var S[] = { 0xE17654, 0x2AA965, 0xF06541, 0xE35421, 0x236510, 0x796540, 0x936542 }
var D[] = { '0', '1', '2', '3', '4', '5', '6', '7', '8', '9' }
var px[4]
var py[4]
var qx[4]
var qy[4]
var P = 0      // current piece
var N = 0      // next piece
var CP = 0     // current colour
var n = 3      // size of the box the piece turns in
var X = 0
var Y = 0
var NO = 0     // 1 = the last move did not fit
var R = 1      // random state
var G = 0      // ticks per row
var F = 0      // ticks since the last row
var H = 0      // ticks left/right has been held
var KU = 0     // rotate was held last frame
var KB = 0     // b (a while waiting) was held last frame
var ST = 0     // 0 = waiting to start, 1 = playing
var SC = 0
var L = 0

define rnd()
{
	R = ((R * 75) + 74) % 65537
	return R % 7
}

// move by dx, dy (and turn clockwise if rot), only if the piece fits there
define mv(dx, dy, rot)
{
	NO = 0
	var i = 4
	repeat until i < 1
	{
		i -= 1
		var x = px[i]
		var y = py[i]
		if rot
		{
			x = (n - 1) - y
			y = px[i]
		}
		qx[i] = x
		qy[i] = y
		x += X + dx
		y += Y + dy
		if (x < 0) || ((x > 9) || (y > 19))
		{
			NO = 1
		}
		else if B[x + (y * 10)]
		{
			NO = 1
		}
	}
	if NO == 0
	{
		X += dx
		Y += dy
		i = 4
		repeat until i < 1
		{
			i -= 1
			px[i] = qx[i]
			py[i] = qy[i]
		}
	}
}

define spawn()
{
	P = N
	N = rnd()
	n = 3
	if P < 2
	{
		n = 4
	}
	var m = S[P]
	var i = 4
	repeat until i < 1
	{
		i -= 1
		px[i] = m & 3
		py[i] = (m >> 2) & 3
		m = m >> 4
	}
	CP = m
	X = 3
	Y = 0
	F = 0
	mv(0, 0, 0)
	if NO
	{
		ST = 0
	}
}

// lock the piece, clear full rows, then bring in the next piece
define land()
{
	var i = 4
	repeat until i < 1
	{
		i -= 1
		B[(X + px[i]) + ((Y + py[i]) * 10)] = CP
	}
	var y = 19
	var c = 0
	repeat until y < 0
	{
		var f = 1
		var x = 10
		repeat until x < 1
		{
			x -= 1
			f = f && B[x + (y * 10)]
		}
		if f
		{
			c += 1
			i = (y * 10) + 9
			repeat until i < 10
			{
				B[i] = B[i - 10]
				i -= 1
			}
			repeat until i < 0
			{
				B[i] = 0
				i -= 1
			}
		}
		else
		{
			y -= 1
		}
	}
	L += c
	SC += c * (c * 100)
	G = 44 - (5 * floor(L / 10))
	if G < 4
	{
		G = 4
	}
	spawn()
}

define start()
{
	var i = 200
	repeat until i < 1
	{
		i -= 1
		B[i] = 0
	}
	SC = 0
	L = 0
	G = 44
	KU = 1
	ST = 1
	N = rnd()
	spawn()
}

define cel(x, y)
{
	fill_rect(6 + (x * 14), 34 + (y * 14), 13, 13)
}

// six digits, right aligned
define num(y, v)
{
	var x = 216
	repeat until x < 176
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
		// left/right: move once, then repeat every 6 ticks after 16 held
		// (16 is longer than one frame on the ~5 fps Pico, so a short press moves just once)
		var h = right_key() - left_key()
		if h == 0
		{
			H = 0
		}
		else
		{
			if H == 0
			{
				mv(h, 0, 0)
			}
			if H > 16
			{
				mv(h, 0, 0)
				H = 10
			}
			H += U
		}

		var k = up_key() || a_key()
		if k > KU
		{
			// turn; if it does not fit, try nudging 1 right, 1 left, 2 right, 2 left
			mv(0, 0, 1)
			var d = 1
			repeat until d > 2
			{
				if NO
				{
					mv(d, 0, 1)
				}
				d = (d < 0) + (0 - d)
			}
		}
		KU = k

		k = b_key()
		if k > KB
		{
			NO = 0
			repeat until NO
			{
				mv(0, 1, 0)
			}
			land()
		}
		KB = k

		var g = G
		if down_key()
		{
			g = 2
		}
		F += U
		if F > g
		{
			F = 0
			mv(0, 1, 0)
			if NO
			{
				land()
			}
		}
	}
	else
	{
		R += 1
		var s = a_key()
		if s > KB
		{
			start()
		}
		KB = s
	}

	back(1)
	clear()
	fore(9)
	fill_rect(6, 34, 140, 280)
	var i = 200
	repeat until i < 1
	{
		i -= 1
		if B[i] > 0
		{
			fore(B[i])
			cel(i % 10, floor(i / 10))
		}
	}
	if ST
	{
		fore(CP)
		i = 4
		repeat until i < 1
		{
			i -= 1
			cel(X + px[i], Y + py[i])
		}
		var m = S[N]
		fore(m >> 16)
		i = 4
		repeat until i < 1
		{
			i -= 1
			cel(12 + (m & 3), (m >> 2) & 3)
			m = m >> 4
		}
	}
	else
	{
		fore(1)
		fill_rect(14, 150, 124, 32)
		fore(255)
		text(20, 158, 2, 'PRESS A')
	}
	fore(255)
	text(6, 10, 2, 'BLOCKFALL')
	text(160, 130, 1, 'SCORE')
	num(142, SC)
	text(160, 170, 1, 'LINES')
	num(182, L)
	present()
}
