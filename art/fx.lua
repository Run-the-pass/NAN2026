-- 이펙트. 설비에서 무슨 일이 났는지 한 번 보여 주고 사라진다. 한 칸(32px)을 넘지
-- 않고 0.5초 안팎에 끝낸다. 점은 1~3px로만 바꿔 커지고 작아진다.
local lib = dofile(app.params.dir .. "/lib.lua")

-- 조각들이 튀어나와 떨어진다. bits: { 각도, 빠르기, 크기, 색 }
local function burst(count, bits, options)
  local out = {}
  for at = 1, count do
    local c = lib.canvas(32, 32)
    local t = at / count
    for _, b in ipairs(bits) do
      local x = 15.5 + math.cos(b[1]) * b[2] * t * (options.reach or 1)
      local y = (options.y or 18) + math.sin(b[1]) * b[2] * t + (options.fall or 10) * t * t
      local size = math.max(1, math.ceil(b[3] * (1 - t * 0.8)))
      if t < 0.95 or b[3] > 1 then c:rect(math.floor(x), math.floor(y), size, size, t > 0.6 and b[5] or b[4]) end
    end
    out[at] = c
  end
  return out
end
local function ring(list, count, speed, size, from, to)
  local bits = {}
  for at = 1, count do
    local tone = list[at % #list + 1]
    bits[at] = { from + (to - from) * (at - 0.5) / count, speed * (at % 3 == 0 and 0.65 or 1), size - at % 2, tone[1], tone[2] }
  end
  return bits
end
-- 뭉게뭉게 오르는 것.
local function puff(count, tones, sway)
  local out = {}
  for at = 1, count do
    local c = lib.canvas(32, 32)
    local t = (at - 1) / (count - 1)
    for n, x in ipairs({ 11, 16, 21 }) do
      local late = t - (n % 2) * 0.18
      if late >= 0 and late < 0.85 then
        local r = 1.4 + 2.2 * math.sin(math.min(1, late * 1.4) * math.pi)
        c:ellipse(x + math.sin(late * 6 + n) * sway, 24 - late * 22, r, r, late > 0.5 and tones[2] or tones[1])
      end
    end
    out[at] = c
  end
  return out
end
local function star(c, x, y, r, color, core)
  c:rect(x - r, y, r * 2 + 1, 1, color); c:rect(x, y - r, 1, r * 2 + 1, color); c:rect(x - 1, y - 1, 3, 3, color)
  c:set(x, y, core)
end
local shine = {}
for at = 1, 7 do
  local c = lib.canvas(32, 32)
  for n, p in ipairs({ { 7, 12 }, { 24, 9 }, { 16, 4 }, { 10, 24 }, { 25, 22 } }) do
    local r = ({ 1, 2, 3, 2, 1, 0, 0, 0, 0 })[at - n % 3 + 1] or -1
    if at - n % 3 >= 0 and r >= 0 then star(c, p[1], p[2], r, r >= 2 and "lemon" or "amber", "white") end
  end
  shine[at] = c
end
-- 집은 물건의 양옆에서 한 박자씩 어긋나게 솟는다. 중앙은 비운다.
local lift = {}
for at = 1, 7 do
  local c = lib.canvas(32, 32)
  for n, x in ipairs({ 4, 27 }) do
    local t = at - n + 1
    local r = ({ 1, 2, 3, 2, 1, 0 })[t]
    if r then
      star(c, x, 23 - 3 * t, r, t < 4 and "butter" or "lemon", "white")
      if t >= 2 and t <= 4 then c:rect(x, 29 - 3 * t, 1, 3, "amber") end
    end
  end
  lift[at] = c
end
local coins = {}
-- 동전은 가운데부터 튀어 오른 뒤 양옆으로 흩어져 별빛으로 사라진다.
for at = 1, 11 do
  local c = lib.canvas(32, 32)
  for n = -1, 1 do
    local t = at - math.abs(n)
    if t > 0 and t <= 10 then
      local x = 16 + n * math.min(11, 4 + t)
      local y = 26 - math.floor(math.sin(t * 0.24) * (21 - math.abs(n) * 4))
      if t < 8 then
        local r = ({ 3, 2, 1, 2 })[(t + n) % 4 + 1]
        c:ellipse(x, y, r, 4, "ember"); c:ellipse(x, y - 0.5, r, 3.5, "lemon")
        c:rect(x, y - 2, 1, 5, r > 1 and "amber" or "white")
        c:rect(x - 1, y - 3, 2, 1, "white")
      else
        star(c, x, y - t + 8, 11 - t, "lemon", "white")
      end
    end
  end
  c:outline("wood")
  coins[at] = c
end
local zap = {}
for at = 1, 5 do
  local c = lib.canvas(32, 32)
  for n = 0, 2 do
    local x, y = 6 + n * 9 + (at + n) % 3, 6 + (at * 5 + n * 7) % 9
    if (at + n) % 4 ~= 0 then
      c:line(x, y, x + 2, y + 5, "lemon", 2); c:line(x + 2, y + 5, x - 1, y + 7, "lemon"); c:line(x - 1, y + 7, x + 1, y + 12, "butter", 2)
    end
  end
  c:outline("ember")
  zap[at] = c
end
local flame = {}
for at = 1, 6 do
  local c = lib.canvas(32, 32)
  local power = math.sin(at / 6 * math.pi)
  for x = 5, 26 do
    local high = math.floor(power * (6 + 9 * math.abs(math.sin(x * 0.55 + at * 1.6))) * (1 - math.abs(x - 15.5) / 13))
    if high > 0 then
      c:rect(x, 27 - high, 1, high, "red"); c:rect(x, 27 - math.floor(high * 0.75), 1, math.floor(high * 0.75), "ember"); c:rect(x, 27 - math.floor(high * 0.4), 1, math.floor(high * 0.4), "lemon")
    end
  end
  flame[at] = c
end
local PI = math.pi
-- 슬라임이 지나간 자리에 남는 점액. 바닥에 납작하게 깔렸다가 마르듯 오므라든다.
local function trail(dark, light, shine)
  local out = {}
  for at, r in ipairs({ 9, 9, 8, 7, 5, 3, 2 }) do
    local c = lib.canvas(32, 32)
    c:ellipse(15.5, 26.5, r, r > 5 and 2.5 or 1.5, dark); c:ellipse(15.5, 26, r - 1, r > 5 and 1.5 or 1, light)
    if r > 4 then c:rect(16 - r // 2, 25, 2, 1, shine) end
    out[at] = c
  end
  return out
end
lib.save(app.params.dir .. "/fx.aseprite", {
  { "trail-water", 110, trail("azure", "sky", "foam") }, { "trail-fire", 110, trail("coral", "ember", "lemon") },
  { "trail-lightning", 110, trail("amber", "lemon", "white") }, { "trail-earth", 110, trail("leaf", "grass", "sprout") },
  { "lift", 55, lift }, { "place", 60, burst(5, ring({ { "white", "mist" } }, 8, 11, 2, 0, 2 * PI), { fall = 0 }) },
  { "chips", 60, burst(6, ring({ { "sprout", "lime" }, { "ember", "coral" }, { "cream", "sand" } }, 10, 15, 3, 1.1 * PI, 1.9 * PI), { fall = 16 }) },
  { "splash", 60, burst(6, ring({ { "aqua", "sky" }, { "foam", "aqua" } }, 11, 15, 3, 1.05 * PI, 1.95 * PI), { fall = 15 }) },
  { "embers", 70, burst(6, ring({ { "lemon", "ember" }, { "ember", "red" } }, 8, 14, 2, 1.2 * PI, 1.8 * PI), { fall = -4 }) },
  { "oil", 60, burst(6, ring({ { "lemon", "amber" }, { "butter", "honey" } }, 9, 12, 2, 1.1 * PI, 1.9 * PI), { fall = 12 }) },
  { "steam", 80, puff(8, { "white", "mist" }, 1.5) },
  { "smoke", 85, puff(8, { "steel", "slate" }, 2) },
  { "zap", 60, zap }, { "flame", 60, flame }, { "shine", 65, shine }, { "coins", 55, coins },
})
