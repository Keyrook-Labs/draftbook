# DRAFTBOOK scoring methodology

Every number on the desk comes from the formulas below. They are implemented in
`src/engine/draft.ts` and `src/engine/macro.ts`, are fully deterministic (same
input, same output), and are covered by `src/engine/draft.test.ts`. There is no
LLM, no randomness and no network call.

All champion metadata (`src/data/champions.ts`) and all team/player data
(`src/data/presets.ts`) is a hand-authored, synthetic coaching model. It is not
GRID, Riot, or official match data.

## 1. Fearless lockouts

For game index `g` (0-based) and team `T`:

| Mode | Locked set for `T` in game `g` |
|---|---|
| Hard Fearless | every champion **picked** by either team in games `0 … g-1` |
| Soft Fearless | every champion **picked by `T`** in games `0 … g-1` |
| Standard | ∅ |

Bans never lock. A champion may be **picked** by `T` only if it is not in `T`'s
locked set and has not been used (picked or banned) in the current game. A
champion may be **banned** by `T` only if the *opponent* could still pick it
(banning a champion the opponent is already locked out of wastes the ban).
Attribution is by team, not by side, so side swaps between games never move a
lock to the wrong team.

Imported JSON is replayed action by action through these rules, so an illegal
state cannot be loaded.

## 2. Pool depletion

For each team and role, the player's scouted pool (Signature / Comfort / Pocket)
is classified per entry:

- `locked`: Fearless-locked for that team
- `picked`: picked by that team this game
- `banned`: banned this game
- `taken`: picked by the other team this game
- `open`: still draftable now

`open` is the count of draftable comfort champions, `alive` is the count not
Fearless-locked (still available later in the series), and `T1` is the number of
Tier-1 meta champions for that role that are not locked for the team.

**Depletion alert:** raised for any role that the team has not filled yet in the
current game when `open ≤ 2` (`critical` at `open ≤ 1`).

## 3. Pinch-ban value

For opponent team `O` and candidate champion `c`, summed over every opponent
player `p` whose role is still unfilled and whose pool has `c` open:

```
pinch(c) = Σ  tierWeight(c in p) × 2 / (open_p + 1)
tierWeight: Signature 1.0 · Comfort 0.7 · Pocket 0.4
```

The scarcer the remaining pool, the more a ban on it hurts: a Signature with
only one comfort pick left is worth `1.0`, the same Signature in a five-champion
pool is worth `0.33`. The Scout tab and stage sheet list
`40 × (pinch + metaBonus)` where `metaBonus` is `0.15` for Tier-1 and `0.05` for
Tier-2 champions (only when `pinch > 0`).

## 4. Next-slot recommendations

Each candidate gets a list of signed reasons. The score is exactly the sum of
the reasons shown on screen.

### Bans (acting team `A`, opponent `O`)

| Reason | Points |
|---|---|
| Denies `<player>` comfort (pinch) | `40 × pinch contribution` per player |
| Tier-1 / Tier-2 meta threat | +12 / +5 |
| Flex threat into two or more of `O`'s open roles | +4 |
| `O` already filled every role this champion plays | −20 |
| Counters one of our locked picks | +7 each |
| Breaks a synergy with one of `O`'s picks | +6 each |
| `O`'s scouted Phase-1 ban priority on this side, rate ≥ 40% (Phase 1 only) | +3 |
| Our own Signature / other pool pick (we would be banning ourselves) | −14 / −8 |

### Picks

Candidates must fit one of `A`'s open roles (primary role first, then flex).

| Reason | Points |
|---|---|
| Tier-1 / Tier-2 / off-meta | +14 / +8 / +2 |
| Flexed off primary role | −2 |
| Signature / Comfort / Pocket for our player in that role | +12 / +8 / +3 |
| Synergy with one of our picks | +8 each |
| Counters an enemy pick / countered by an enemy pick | +7 / −7 each |
| Fixes AP gap (we are ≥ 65% physical, champion ≤ 30% physical) | +10 |
| Fixes AD gap (we are ≤ 35% physical, champion ≥ 70% physical) | +10 |
| Creates a full-AD / full-AP stack (3+ picks) | −8 |
| Adds primary engage / frontline / waveclear / peel for hypercarry | +8 / +6 / +4 / +6 |
| Denies opponent's remaining comfort in an open role | `20 × pinch(c)` |
| Burns a scarce comfort pick for the next game (`alive ≤ 3`) | −6 |
| Preserves the next game's pool (non-pool meta pick, `alive ≤ 4`) | +4 |
| Blind risk during Pick Phase 1: open counters still available | −2 each, max −8 |
| Safe blind pick (no open counters) | +3 |

Ties are broken alphabetically by champion id, so the ranking is stable.

### Step and Play out

**Step** (`N`) locks `recommendNextSlot`: the #1 entry of the ranking above. If
no candidate scores (for example, no open champion fits an open role), it falls
back to the first legal champion by id. **Play out** repeats Step until the
active game reaches 20/20. Each lock goes through the same `act` command as a
manual click, so Fearless rules hold at every slot. Because the ranking is
deterministic, the same series always plays out the same way, and `Z` undoes
one action at a time. `?demo=mid` is the Apex Bo5 preset played forward 11
slots this way (BP1 through RP4).

## 5. Comp evaluation

### Damage split

```
weight(c) = 0.35 if UTIL, else 0.6 if Frontline, else 1.0
phys(c)   = 0.9 AD · 0.1 AP · 0.5 MIX/UTIL
physical% = Σ weight·phys / Σ weight
```

With 3+ picks, `physical ≥ 75%` flags **full AD** and `≤ 25%` flags **full AP**.

### Power spike curve

Mean of the picks' Early (0–14 min), Mid (14–26 min) and Late (26+ min) spike
scores, each on a 0–100 scale.

### Objective win-condition radar

Role weights use the actual role assignment (after flex swaps).

```
Grubs (6-min)  = 0.7 × weighted mean(grubs)  + 0.3 × early
                 weights TOP 1 · JGL 1.4 · MID 1 · BOT 0.5 · SUP 0.6
2-Drake stack  = 0.7 × weighted mean(drake) + 0.3 × (early + mid) / 2
                 weights TOP 0.4 · JGL 1.2 · MID 0.8 · BOT 1.2 · SUP 1
Atakhan/Baron  = 0.45 × late + 55 × min(1, (Poke + 0.75·Waveclear + 0.5·Frontline) / (4·fill))
Side-lane 1-3-1= 0.3 × mid  + 70 × min(1, (Splitpush + 0.4·Waveclear + 0.3·Pick) / (2.4·fill))
fill           = min(1, picks / 5)
```

All axes are clamped to 0–100.

### Cohesion checks

Needs (shown after 3+ picks unless noted): no Engage, no Frontline, MID without
Waveclear (shown immediately), no Waveclear on the team, Hypercarry without Peel,
full-AD / full-AP. Strengths: primary engage source, frontline, Pick ≥ 2 with
Engage ("Strong Pick + Reset Core"), Poke ≥ 2, Splitpush with Waveclear ≥ 2,
Hypercarry with Peel ≥ 2.

### Draft edge

```
composite = 0.5 × mean(radar) + 0.3 × mean(spikes) + 0.2 × cohesion%
cohesion% = 100 × strengths / (strengths + needs)
edge      = composite(Blue) − composite(Red)
```
