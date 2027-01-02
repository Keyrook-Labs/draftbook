# DRAFTBOOK scoring methodology

Every number on the desk comes from the formulas below. They are implemented in
`src/engine/`, are fully deterministic (same input, same output), and are covered
by the Vitest suite (199 tests as of v3.0: 182 in `src/engine/draft.test.ts`,
two server renders of the stage sheet in `src/components/sheet.test.ts`, six of
the Draft Coach cards in `src/components/coach.test.ts`, three for the report
download and its two buttons in `src/components/export.test.ts`, three of the
Scout tab and stage sheet around a match-log import in
`src/components/scout.test.ts`, and three for the shipped license bundle in
`src/licenses.test.ts`).
There is no LLM, no randomness and no network call.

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

### Keeping a series legal (v2.6)

A saved series is reloaded by that same replay, so no command may leave a game
that breaks the rules. `fearlessConflicts(series)` lists every pick or ban the
series' mode forbids: the champion, the game whose pick locks it, the later game
that uses it, and whether that use is a pick or a ban.

- **Mode switch** (`setMode`): the series is checked under the new mode, and any
  conflict refuses the switch. A looser mode can never conflict.
- **Branch load** (`loadBranch`): the branch is applied to a copy, which must
  have no conflicts and must replay. Otherwise nothing changes.
- **Redraft** (`act`): locks carry forward, so a pick in game `g` is also refused
  when a later game needs the champion open. Under Hard that is any later pick or
  ban of it. Under Soft it is a later pick by the same team or a later ban by the
  other one. Step, Play out and the recommendations skip those champions.

Bans count. Soft lets a team ban its own earlier pick, because the opponent can
still take it. Hard does not, so that ban alone blocks a switch to Hard.

### Keeping drafted games (v2.9)

A Bo3 has no Game 4 or 5, so `setFormat` refuses Bo5 → Bo3 while either holds a
ban, a pick or a result. The notice names each one and what it holds, and nothing
changes. Once both are undone back to empty, the switch goes through.

## 2. Pool depletion

For each team and role, the player's scouted pool (Signature / Comfort / Pocket)
is classified per entry:

- `locked`: Fearless-locked for that team
- `picked`: picked by that team this game
- `banned`: banned this game
- `taken`: picked by the other team this game
- `open`: still draftable now

`open` is the count of draftable scouted champions (Pocket included), `alive` is the count not
Fearless-locked (still available later in the series), and `T1` is the number of
Tier-1 meta champions for that role that are not locked for the team.

**Depletion alert:** raised for any role that the team has not filled yet in the
current game when `open ≤ 2` (`critical` at `open ≤ 1`). A pool with nothing open
is reported as empty. One with only Pocket picks open names them and says there is
no Signature or Comfort pick. One with both counts the Pocket picks apart
(`1 sig/comfort (+1 pocket)`).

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
| Flex threat: two or more roles `O` could still give it (§15) | +4 |
| `O` has no listed role left for it, even if its flex picks move (§15) | −20 |
| Counters one of our locked picks | +7 each |
| Breaks a synergy with one of `O`'s picks | +6 each |
| `O`'s scouted Phase-1 ban priority on this side, rate ≥ 40% (Phase 1 only) | +3 |
| Our own Signature / other pool pick (we would be banning ourselves) | −14 / −8 |

### Picks

Candidates must fit a listed role on `A`'s side, primary first, moving `A`'s flex
picks over if needed (§15), and must not be needed by a later game (§1).

| Reason | Points |
|---|---|
| Tier-1 / Tier-2 / off-meta | +14 / +8 / +2 |
| Flexed off primary role | −2 |
| Pick Phase 1: would still hide two or more lanes (§15) | +5 |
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

Ties are broken alphabetically by champion id, so the ranking is stable. The
desk lists the top five, and `1`–`5` lock them (§19). The #1 card shows every
reason behind its score; #2–#5 show the leading one and keep the rest in their
hover text.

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

Mean of the picks' Early, Mid and Late spike scores, each on a 0–100 scale.
The three are game-state windows, about 0–14, 14–26 and 26+ minutes. They are
approximations of how a game develops, not turret-plate timers: since
[Patch 26.1](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/)
plates are permanent and no longer fall off at a set time.

### Objective win-condition radar

The four axes follow the Season 2026 clock (`OBJECTIVES` in
`src/engine/macro.ts`): Voidgrubs spawn once at 8:00, Rift Herald at 15:00 and
Baron Nashor at 20:00, the last set by
[Patch 26.1](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/).

| Window | What the axis scores |
|---|---|
| Voidgrubs (8:00, setup 7:45) | each champion's Voidgrubs / Herald priority and the early spike |
| 2-Drake / Rift Herald (15:00) | the Dragon stack the comp can hold going into Herald |
| Baron Siege (20:00+) | late spike and siege tags |
| Side-lane 1-3-1 | mid spike and split tags |

Role weights use the actual role assignment (after flex swaps).

```
Voidgrubs      = 0.7 × weighted mean(grubs)  + 0.3 × early
                 weights TOP 1 · JGL 1.4 · MID 1 · BOT 0.5 · SUP 0.6
2-Drake stack  = 0.7 × weighted mean(drake) + 0.3 × (early + mid) / 2
                 weights TOP 0.4 · JGL 1.2 · MID 0.8 · BOT 1.2 · SUP 1
Baron siege    = 0.45 × late + 55 × min(1, (Poke + 0.75·Waveclear + 0.5·Frontline) / (4·fill))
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

## 6. Match-log importer (v2.1, extended in v3.0)

`src/engine/importer.ts` builds the scouted opponent's `TeamProfile` from one
of two inputs. Both are normalised into one record per game of the scouted team.

- **Pro CSV**: `game_id,side,opponent,picks,bans,first_grubs,first_drake,herald_tower,lane_swap,win`.
  Picks are five champions in `TOP|JGL|MID|BOT|SUP` order, optionally as
  `Handle:Champion`. Bans are the team's own bans in draft order. Flags accept
  `1/0`, `true/false`, `yes/no`, `W/L`; a blank flag counts as unknown and is
  left out of that percentage. `# team: Name (TAG)` names the team.
- **GRID-style JSON**: modelled on the GRID Series State shape (`games → teams →
  players → character.name`, `team.side`, `team.won`, bans from `draftActions`
  of type `ban` whose `drafter.id` is the team). A `{ data: { seriesState } }`
  envelope is unwrapped. Without an explicit team, the most frequent non-Cloud9
  team is scouted. Missing roles are filled from champion primary/flex roles.
  This shape has not been tested against a live GRID feed.

**Synthetic logs.** A CSV comment starting `# Synthetic`, or `synthetic: true`
on the JSON series, is carried in the profile's source label (`synthetic Pro CSV
· 12 games`). The stage sheet, report, Discord brief and share links keep it.
Both one-click samples declare it.

**One Fearless series.** A champion appears once per Fearless series, so games
played cannot separate a player's picks. When a GRID-style series is marked
`fearless: true`, has two to five games and the scouted team repeats no
champion, tiers follow pick order (games sorted by `sequenceNumber`): Games 1–2
**Signature**, Games 3–4 **Comfort**, Game 5 **Pocket**. It is a priority
heuristic: it assumes a team takes what it values most first. Otherwise the
count rule below applies.

Derived values:

```
pool per role: rank champions by games, then wins, then name; keep 7
  Signature  games ≥ 2 and games ≥ 25% of the role's games (max 2 per role)
  Comfort    games ≥ 2
  Pocket     1 game
winRate      = round(100 × wins / games)
P1 ban rate  = round(100 × games on side S with the champion in bans[0..2] / games on side S)
grubsPrio, firstDrakePrio, heraldToTower, laneSwap = % of known flags that are true
jgPathTop    = grubsPrio (neither input carries the jungle start, so Voidgrubs priority is the proxy;
               the Scout tab and stage sheet label it as one)
handle       = most frequent player name in that role, else "<TAG> <Role>"
```

Malformed structure (missing columns, wrong field count, bad side or flag,
fewer than five picks, unparseable JSON) raises an `ImportError` with the line
or game number. Unknown champion names are skipped with a warning. Loading the
profile replaces only `series.away`; draft actions and Fearless locks are
unchanged. Every view reads the series, so pool status, depletion alerts, pool
survival, pinch values (§3), coach scores (§4), the flex alert and the stage
sheet recompute from the imported profile at once.

The two one-click samples are synthetic: a 12-game split scrim CSV (Ironvale
Esports) and a Hard Fearless Bo5 in GRID-style JSON (Tidewater Esports).

## 7. Tactical callout (v2.1)

`tacticalCallout(series, champ)` is computed from the perspective of the team on
the clock.

- **Spikes**: the champion's early/mid/late values; the peak is the largest.
- **Synergy (pick)**: synergy pairs with our current picks; adds missing engage
  or frontline; flags a new full-AD/AP stack or fixes an AD/AP gap.
- **Synergy (ban)**: synergy pairs the ban breaks on the enemy side.
- **Flex bluff (pick, Pick Phase 1)**: `Flex hides <roles> until Phase 2` when the
  champion would still be ambiguous next to our picks (§15).
- **Matchups**: `Punishes X <weakness>` for each drafted enemy this champion
  counters, `Countered by X` for the reverse, and before the last pick a blind
  risk list of open counters that fit an open enemy role. The weakness label is
  the first that applies: early spike ≤ 50 → weak early lane, Hypercarry →
  scaling window, Poke → poke lane, Splitpush → side-lane split, Frontline,
  Engage, else lane.
- **Fearless impact (pick, Hard/Soft, games left)**:
  `Leaves N <Role> <primary tag> picks` counts Tier-1/2 champions with that role
  and tag still unlocked for us once this game's picks lock. `Burns <player>
  <tier>` counts our player's pool picks left. `Denies <player> …` fires when the
  champion is in the opponent's live pool; "last Signature" when no other
  Signature of that player survives (Hard only; Soft denies this game only).
- Bans never lock, Standard has no Fearless cost, and the final game has none.

## 8. Series attrition (v2.1)

```
added(game)  = actual picks (Hard: both teams; Soft: one team's) for done/live games,
               10 (Hard) or 5 (Soft) for projected games; 0 in Standard
locked(game) = cumulative sum of added
alive(team, role) = pool picks not locked once the active game's picks lock
gamesLeft    = format − active game number
severity     = critical if alive < gamesLeft or alive = 0; warn if alive ≤ gamesLeft + 1
emptyBy      = active game number + alive + 1 (if within the series), assuming one pool pick per game
```

The role shown as running dry first is the most severe, then fewest alive, with
the opponent listed before Cloud9 on ties.

## 9. Lock provenance, turn clock and Discord brief (v2.2)

**Lock provenance** names the earliest earlier-game pick that creates the lock
for the team (Hard: a pick by either team; Soft: that team's own pick): game
number, the side and team that picked it, draft slot, final role and player.
Bans never create a lock.

**Turn clock**: 30 s per turn, shown as whole seconds rounded up. Ticks are
clamped to 0–30 s. It is urgent when it shows fewer than 10 s and expired at 0.
A new turn (pick, ban, undo or game switch) always starts at 30 s; a running
clock keeps running and a paused one stays paused. A completed draft stops it.

**Discord brief** (`src/engine/brief.ts`):

- *Locked count*: champions Fearless-locked for the team in the game shown, out
  of 71. Soft mode lists each team.
- *Pinch-ban alerts*: the two thinnest opponent role pools, ordered by fewest
  champions left, then higher best tier, then role order. While our side still
  has a ban this game, that is the unfilled roles' open champions. After that,
  it is every role's champions that survive Fearless into the next game.
- *Damage split (AD / AP / True)*: same weights as §5. Each champion's true
  share `t` is carved out of its physical and magic share:
  `AD = Σ w·(1−t)·phys / Σ w`, `AP = Σ w·(1−t)·(1−phys) / Σ w`,
  `True = Σ w·t / Σ w`, rounded by largest remainder so they total 100.
  `t` is a rough hand-authored estimate: Fiora 0.3; Ahri, Camille 0.2; Gwen,
  Yone, Smolder, Corki 0.1; Syndra, K'Sante 0.05; everyone else 0. The desk's
  two-way damage bar and the recommendations do not use it.
- *Power-spike window*: the phase with the side's largest lead in mean spike
  score over the enemy (shown when the lead is at least 1 point). With no enemy
  picks yet it is the side's peak phase.
- Imported names are flattened to one line, length-capped, Markdown-escaped and
  stripped of live `@` mentions.

## 10. Branch comparison (v2.3)

`compareBranches(a, b, scoutProfile, ctx)` in `src/engine/branchDiff.ts` diffs
branch B against branch A. `ctx` is our team profile, the Fearless mode, the
format and the games already played.

- **Edge**: each branch's §5 draft edge, quoted for the team that is Blue in A
  (so a side swap between branches cannot flip the meaning). Delta = B − A.
- **Picks**: champion per role for both teams. Branches that differ only in
  bans are reported as such.
- **Damage split** and **power-spike window**: as in §9, per team, plus the
  change in mean Early / Mid / Late spike.
- **Burns**: a branch's picks carry into later games unless it is the final game
  or Standard draft. Under Hard Fearless a champion counts as a difference only
  if one branch picks it and the other does not; under Soft Fearless the picking
  team has to differ too.
- **Comfort picks left**: for each role pool, `before` = scouted champions not
  locked by earlier games, `after` = those still unlocked once the branch's
  picks lock. A pool is flagged when `after < 2`.
- **Different draft steps** are allowed: unfilled slots show as empty, and the
  comparison says which step each branch is at.

**Save Current + Compare Alternate** (`saveComparisonPair`):

1. Line A is the current draft, played out with Step (§4) if unfinished.
2. Line B is the single saved branch, if it is for this game and side and
   departs from line A.
3. Otherwise line B repeats line A up to our first pick slot still open on the
   board (on a finished draft, our last pick). From there our side takes its
   highest-ranked pick that line A does not use. Every other slot repeats line A
   when that is still legal.

Identical branches are not saved twice, and the draft on the board is unchanged.

## 11. Pool survival (v2.4)

`analyzePoolSurvival(series, scoutProfile)` in `src/engine/poolSurvival.ts`
counts, for every player on both teams, the Signature and Comfort champions
still unlocked for the next game. Pocket picks are not counted. Picks already
made in the current game count as locked. In the last game of the series it
counts what is still draftable now, and roles already drafted show their pick.

- **Status**: `SAFE` 4 or more · `WATCH` 3 · `PINCH RISK` 2 · `CRITICAL` 1 or
  none.
- **Target**: the thinnest opponent role that is still undrafted: fewest
  champions left, then the higher best tier, then role order. There is no target
  while every opponent role is `SAFE`.
- **Pinch ban**: taken from the target, or from the next thinnest role that is
  not `SAFE` when the target has nothing left. It is the champion with the
  highest `Σ tierWeight × 2 / (remaining + 1)` over the opponent roles that can
  still play it, with the tier weights of §3. Bans never lock, so it applies to
  the forecast game. In the last game it appears only while our side has a ban
  left.
- **Guard**: our thinnest role, when it has two champions or fewer.
- **Standard draft**: nothing carries over, so there is no target or ban.

The stage sheet lists bans for the current game while our side still has one, and
otherwise for the next game. When that list is for the forecast game, the pinch
ban above leads it, followed by §3 pinch values in order. The leading ban can
therefore show a lower value than the bans under it.

## 12. Share links (v2.5)

`src/engine/shareLink.ts` writes a series into `?s=v1.<base64url>`. The stage
sheet's form is `#/sheet?s=…`.

The payload is binary, in this order:

1. Fearless mode, Bo3/Bo5 and the active game (one byte).
2. The preset shown in the header and the preset the series started from.
3. Per game: the Blue team and result, one byte per pick or ban (an index into an
   append-only champion table), and 3 bits per pick for its role after flex swaps.
4. Gameplan notes.
5. Title, subtitle, series id and team profiles, each only if it differs from the
   starting preset.
6. What-if branches.
7. A CRC-32 of everything above.

A team profile that matches its preset is not stored. If a later release changed a
preset's pools, an old link would show the new pools; the draft and notes would be
unchanged.

**Length.** The whole URL is kept under 2,000 characters, so it fits in one
Discord message. When it would not fit, the gameplan notes are cut (never inside
a character) and the desk says so. A branch that no longer replays legally (for
example after an earlier game was redrafted) is left out, and the desk says so.
Measured on the GitHub Pages URL: 382 characters for `?demo=mid`; 1,315 for a
completed Bo5 with an imported opponent and four branches.

**Validation.** Decoding checks the CRC, the base64url alphabet and length, and
the range of every field. It then replays every game and branch through the same
rules as a manual lock (§1) and runs the series through the JSON validator. A
result on an unfinished draft is refused. A link that fails is not opened: the
desk shows the reason and the board saved in this browser.

The CRC catches links that were cut or altered in transit. It is not a signature:
someone can build a different link by hand, and it opens if it describes a legal
draft.

**Saving.** A board opened from a link is not written to this browser's storage
until the user clicks **Save**.

## 13. Tier-1 meta cliff (v2.5)

`src/engine/cliff.ts`. The Tier-1 champions that can play each role, flex picks
counted in every role: TOP 11, JGL 11, MID 8, BOT 4, SUP 8.

```
open(role, g) = Tier-1 champions for the role not Fearless-locked going into game g
demand        = 2 under Hard (both teams draw from one pool) · 1 under Soft · 0 in Standard
CLIFF Gn      = first game with open < demand
```

The role flagged first is the one with the earliest cliff; ties go to the fewer
champions left, then role order. The call also says when that role reaches zero.

**Projection.** Picks already drafted stand. Every unfinished game is then played
out, in order, with Step (§4) under the mode being forecast. Columns that depend
on an unfinished draft are drawn dashed. The projection follows the coach's
ranking, so it is one plausible series, not a probability. Bans never lock, so a
champion banned in every game stays open. Forecasting another mode does not switch
the series, so it works even where the switch would be refused (§1). **Sim to
G5** (§18) puts the projected line on the desk.

The view always computes Hard, Soft for our team and Soft for the opponent,
whatever mode the series is in. A cell is gold with at most one champion more
than `demand`, red below `demand`, and hatched at zero.

## 14. Silver Scrapes preset (v2.6)

`C9 vs Ironclad — Bo5 G5 Decider` in `src/data/presets.ts` is a hand-authored,
synthetic series replayed through the rules engine. Ironclad and its players are
fictional. Games 1–4 pick 40 different champions, eight per role, and finish 2–2.
Game 5 has its Phase-1 bans in and C9 on the clock at BP1.

That leaves 31 champions unlocked, and 25 open after the bans. Every Signature
plus Comfort pool on both teams counts 0 or 1 (§11), Galio is the only Tier-1
champion left, and the cliff (§13) reads Bot at G3, Mid at G4, then Top, Jungle
and Support at G5.

## 15. Flex reads and concealment (v2.7)

`src/engine/flex.ts`. A side is a bipartite graph between its picks and the five
roles, with an edge for every role a champion lists (`champion.roles`).

**Read.** `readFlex` enumerates every matching that seats the most picks on
distinct listed roles (five picks have at most 1,024 combinations). A pick's
`possibleRoles` are the roles it holds in any of them, `ambiguous` means two or
more, and `resolvedRole` is set when it holds the same single role in all of
them. Enumerating matchings catches what removing single-role teammates would
miss: if two picks can only play Top or Jungle, a third cannot play either.

**Off-role picks.** A champion the coach has moved to a role it does not list is
taken at its word: it reads as that role, and the role is closed to teammates.
When a comp cannot all play a listed role (two top-only picks), neither of those
is marked flex or resolved.

**Seating.** A new pick takes its first open listed role. If there is none, flex
teammates move along the shortest chain that keeps everyone on a listed role. It
goes off-role only when no such lineup exists.

**Undo.** Taking back a pick puts each teammate it moved back where that pick
found it, including a role the coach had set by hand. A teammate the coach has
moved since the pick stays where the coach put it. Replaying the draft rebuilds
the lineup a pick found, except after a hand swap; only then does the game record
it (`rolesBefore`), in saved series, JSON files and branches. Share links do not
carry that record, so on a board opened from a link, undoing a pick made before
sharing reseats flex teammates automatically.

**Concealment.** In Pick Phase 1, a candidate that would still be ambiguous next
to its team's picks adds `+5 Flex hides <roles> until Phase 2`. It means the side
can keep those lanes open into Phase 2; a later Phase-1 pick in one of them ends
it early. Bans and Pick Phase 2 add nothing.

**Display.** The draft columns show `FLEX · <roles>` on ambiguous picks, in place
of the composition tags.

## 16. Coaching report (v2.7)

`src/engine/seriesReport.ts` builds one Markdown file,
`draftbook-<teamA>-vs-<teamB>-report.md`. Team names are lower-cased, runs of
other characters than letters and numbers become `-`, and each is at most 40
characters (`home` or `away` if nothing is left).

- **Objective windows**: each team's radar score (§5) for the four Season 2026
  windows, from the open game's picks so far.
- **Series summary**: Fearless mode, score, and champions locked out of 71 going
  into the current game and once its picks lock (per team under Soft).
- **Game by game**: Blue and Red bans, and picks by role with draft slot. Flex
  notes list each multi-role pick as `FLEX` (two or more roles still fit),
  `hid … into Phase 2` (still ambiguous after its team's three Phase-1 picks) or
  `locked`.
- **Tier-1 cliff**: the §13 board for the series' mode (our team under Soft), G1
  to G5 or G3, with `*` on projected cells, and the coach call.
- **Pool survival**: the §11 counts and call for both teams, then the stage
  sheet's pinch list for the next draft that still has our bans in it.
- **Gameplan notes**: quoted with their line breaks, capped at 5,000 characters.

Imported and typed text (title, team names and tags, player handles, notes, the
import label) is flattened, length-capped and escaped, so Markdown formatting,
HTML, table pipes, `$` math, `@mentions` and bare links are all inert. Control
and bidirectional-override characters are removed. The file carries no
timestamp, so the same series always gives the same report.

## 17. Counter-draft alert (v2.8)

`flexCounterAlert` in `src/engine/flex.ts`, with its inputs gathered by
`opponentFlexAlert` in `src/engine/macro.ts`. It appears while any opponent pick
in the game shown is still ambiguous (§15), and lists those picks with the most
open lanes first. A game with a result gets no alert.

- **Candidates**: champions not used in this game, not Fearless-locked for us or
  needed by a later game (§1), and able to take one of our open roles (flex picks
  may move, §15). Off-meta champions count only if someone on our roster plays
  them. When our pick is on the clock they follow the coach's ranking (§4);
  otherwise our pool tier, then meta tier.
- **Sound**: no opponent pick counters it. **Unpunishable**: no champion the
  opponent could still draft into an open role counters it.
- **Neutralizer**: a sound candidate that counters one of the ambiguous picks,
  trying the most flexible pick first. Before Ban Phase 2 it must also be
  unpunishable.
- **Safe blind**: with no neutralizer, the first candidate that is sound and
  unpunishable.
- **Advice**: before Ban Phase 2, `delay blind lane counter until Phase 2`, then
  the suggestion if there is one. From Ban Phase 2, the suggestion alone, or with
  none, `hold your lane counter for the last pick` (`draft for the comp, not the
  lane matchup` when we have one pick left). With no pick left:
  `confirm their lanes before load-in`.

"Counters" means the hand-authored counter pairs in `src/data/champions.ts`.

## 18. Sim to G5 (v2.8)

`src/engine/seriesSim.ts`. Every unfinished game is played out in order with
Play out (§4): the coach's #1 pick or ban at every slot, through the same `act`
command as a manual lock. Picks already made stand, sides stay as set and no
result is recorded, so under Hard and Soft Fearless the line is the one the §13
cliff projects.

- **Locks**: champions Fearless-locked for our team going into the first
  simulated game, then after each one (`20 → 30 → 40 → 50` on `?demo=mid`). Soft
  counts our own picks; Standard locks nothing.
- **Dry pools**: a role whose Signature and Comfort champions are all locked
  going into the final game. Pocket picks do not count. It is read from the
  scouting on screen, so a profile imported during the preview is judged on its
  own pools.
- **Read-only**: the preview refuses anything that would change a draft, a
  result, the Fearless mode or the format. Storage, share links, exports and the
  stage sheet keep your own draft. Notes, saved branches and imported scouting
  made during the preview are kept when you undo it.
- **Undo**: `Z`, **Undo** or **Undo Sim** restores the drafts, mode, format and
  active game from before the simulation.

## 19. Stage hotkeys (v2.8)

`src/engine/hotkeys.ts` reads one key press together with what has focus.
`1`–`5` (number row by physical key, or numpad) lock the coach's ranked call,
`Shift`+`1`–`5` filter the pool by role, `0` clears the filter and `/` focuses
champion search. It does nothing while a text field, dropdown or dialog has the
keyboard, with `Ctrl`, `⌘` or `Alt` held, or during input-method composition. An
auto-repeated digit never locks.

## 20. Intertemporal Pool-Cost Delta & Shannon Pool Entropy (v3.1)

`src/engine/poolCost.ts` quantifies the multi-game Fearless trade-off ("Win Now
vs Burn Tomorrow") for every candidate recommendation and every branch pair:

- **Today vs Next-Game Split:** separates immediate single-game points (`NOW`,
  e.g. lane counters, comp damage/cohesion, Tier-1 strength) from next-game
  pool impact (`G4` / `G5` comfort burn or preservation) so a coach can see when
  a higher single-game pick burns a scarce role pool for the rest of the series.
- **Role-Pool Cost Delta:** counts how many Signature/Comfort picks each side
  loses in the next game under the active Fearless mode (Hard locks for both
  teams; Soft locks only for the picking team; Standard locks none).
- **Shannon Pool Entropy (`H`):** measures how balanced a team's remaining
  unlocked Signature + Comfort pool stays across all five roles going into the
  next game, normalized onto a `0–100` scale so a role dropping to `0–1`
  comfort picks visibly collapses `H` (e.g. `H 23→18` on the coach card, or
  `ΔH C9 0 · APX +6` in **Branches & Plan**).

### MCP forecasts in v3.13.0

The ban sheet follows the selected team into the next draft with available bans.
For each phase, it ranks denials at that team’s first remaining ban slot using
the pinch value in §3. The baseline advances every intervening slot with the
coach’s #1 move. Phase 2 starts from this baseline, independently of which
Phase 1 candidate the coach inspects.

For a proposed ban, `deltaH = H(after) − H(before)` uses the opponent’s open
Signature and Comfort picks at that slot. A flex ban removes that champion
from each affected pool. The Tier-1 cliff delta compares opening supply for
the target role after replaying the forced ban against the baseline forecast.
It is zero for the ban’s own game because that game has already opened.
Different subsequent picks can change later supply.

Branch comparison quotes the immediate Blue composite edge and each Blue
minus Red objective score after the proposed lock. All shifts are B minus A.
The G4/G5 comfort counts and entropy use separate #1 continuations of each
branch and count locks going into the indicated game.

## 21. Real GRID LoL Walk-Forward Backtest (v3.1)

`scripts/grid-lol-backtest.mjs` evaluates DRAFTBOOK's Empirical-Bayes comfort
prediction and 4-tier Fearless pinch-ban survival scale strictly out-of-sample
against a local clone of `cloud9esports/stl-hackathon-2026-grid-starter`
(`$STL_DATA_DIR/meta/{games,rosters,teams,characters}.csv`, never committed to
this repository):

- **Strict chronological walk-forward:** series are sorted by `started_at`. Each
  prediction uses only strictly earlier series, with exponential recency decay
  (60-day half-life) and an Empirical-Bayes prior strength `α` chosen solely from
  prior series before scoring the held-out series.
- **Hard Fearless conditioning:** from Game 2 onward, champions already picked in
  earlier games of the series are removed before ranking candidates (lifting EB
  Hit@5 from `48.0%` to `64.8%` across `16,430` scored pro picks).
- **Empirical pinch-ban calibration:** across `9,420` Game 2+ picks, the share
  forced outside a player's pre-series top-5 rises monotonically across
  DRAFTBOOK's exact four survival buckets (`SAFE 39.9% → WATCH 52.3% → PINCH
  RISK 63.1% → CRITICAL 86.6%`).
- **License boundary:** `src/grid-license.test.ts` verifies that zero raw GRID
  files, real pro team names, or player handles appear in `src/data/` or `docs/`.
