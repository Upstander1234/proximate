# Northwood: the city the game is set in

Written for the people who will write calls, dialogue and scenarios in this city,
and for whoever extends its map. Everything here is invented. Northwood is not a
real place and none of these institutions, families or events are real, but the
shape of the city is drawn from how real American port cities grew: Los Angeles
for its bones, New York for its downtown, and the Little Tokyo of a West Coast
city for the dense quarter.

The map that goes with this document is `src/sim3d/world/maps/cityMap.js`, drawn
at `/sim3d-map.html?map=city3d` and checked by `src/scripts/verifyCityMap.mjs`.
Where a fact below has a counterpart in the data, the field is named, because a
history nobody can read from the map is decoration.

---

## 1. The short version

Northwood is a city of about 2.4 by 1.9 kilometers on a Pacific estuary, built
around a lumber landing that became a cannery port that became a container port
that closed. It has a downtown of office towers on Manhattan-proportioned blocks,
a half-kilometer boulevard grid in every direction out of it, a dense Little Tokyo
on 5 meter lanes, two generations of tract housing, a hollowed-out industrial
flat along the water, a state university on the hill, and a highway that cut one
working neighborhood off from the water in 1958 and never gave it back.

Its emergency services are one department, Northwood Fire and EMS, which has run
the ambulances since 1974. The player works out of Station 1, on Alameda
Boulevard at the edge of downtown.

---

## 2. Timeline

**Before the city.** The estuary and the coastal plain were home to Native people
long before any of this, and the city's own records begin with a land claim in
1851. That is a gap in the record, not an absence of history, and any scenario
that touches it should say so plainly rather than invent a nation.

**1851, the landing.** A lumber camp at the mouth of the Alameda River ships
redwood south. The name is literal: the wood to the north. The first street, a
cart track along the water, is where **Route 9** runs today.

**1870s, the canneries.** Salmon, then sardines. A rail spur reaches the wharves
and the packing houses go up behind them. This is **Portside**, and the street
names are still the trade's: Dock Street, Cannery Row.

**1887 to 1905, the plat.** A land company lays out the half-kilometer grid that
the city still runs on, and names the long boulevards after what they reached:
Harbor, Alameda, Central, Vermont, Crenshaw. Streetcars run out Central to the
west, and the first streetcar suburb goes up where **Westpark** is now, which is
why its houses are the oldest and its lots the deepest.

**1900 to 1941, Little Tokyo.** Japanese families, barred by law from owning land
in much of the state, build a dense commercial and residential quarter on cheap
lots west of Alameda Boulevard: shops at the street, housing above and behind,
lanes a cart can pass and a car cannot. The street pattern survives today and is
the reason that quarter looks nothing like the rest of the city.

**1942.** Executive Order 9066 empties the quarter. Families are incarcerated;
businesses are sold for nothing or lost outright. Some return after 1945 to find
their buildings occupied, and some do not return at all. The quarter that exists
today was rebuilt around what came back. Alameda Primary School and the pocket
park on Alameda are named on that block because the community rebuilt there.
Handle this history with care in any scenario, and do not use it for color.

**1936.** City Hall, a federal works project, goes up on the block the city had
kept empty since the plat. The Central Library follows in 1939.

**1942 to 1946, the yard.** A wartime shipyard triples the city's population.
Worker housing is thrown up fast on the flat between downtown and the water:
**Harbor Row**. It was built to last ten years and is still standing.

**1958, the highway.** Route 9 is built along the south edge, on the old cart
track, and Harbor Row loses its walk to the water and its through streets. The
neighborhood has been poorer every decade since. This is the single most useful
fact in this document for anyone writing a call there.

**1962 to 1979, two booms and a bust.** Downtown builds up: office towers on
Central and 2nd, the county hospital rebuilt and designated a trauma center in
1968. Then the canneries close, one a year, from 1979 to 1985. Portside empties.
Nothing replaces it; the warehouses are leased, subleased and finally left.

**1987, the Galleria.** An enclosed mall opens in **North Market** and takes the
retail that had been on the market street for eighty years. The public market
building survives as a market hall; most of its neighbors do not.

**1994, the Alameda Fault earthquake.** Magnitude 6.6. Forty-one dead, most of
them in unreinforced masonry in Little Tokyo and Harbor Row. The county hospital
is red-tagged. Every department in the city dates its mutual-aid plan, its
triage training and half of its equipment to that morning.

**1998.** **Northwood Trauma Center** opens on the east side of downtown to
replace the condemned county hospital: Level I, the only one for forty miles.

**2001 to today.** The university expands up the hill and doubles. Downtown lofts
fill the old office stock. Rents double, then double again. The encampment on
Dock Street has been cleared four times and is there now. The city opened two
shelters, which are full every night.

---

## 3. The districts, and why they look like that

| District | Built | Reads as | On the map |
|---|---|---|---|
| **Downtown** | 1890s plat, towers 1962 to 1979 | Office towers and ground-floor retail on 250 m by 85 m blocks | `zone: "downtown"`, avenues arterial, streets local |
| **Civic Center** | 1936 to 1939 | City Hall, the plaza, police headquarters, the library | landmarks, `upkeep: 0.9` |
| **Little Tokyo** | 1900 to 1941, rebuilt post-1945 | 70 m blocks on 5.5 m lanes, shops at the street, Ginza Street through the middle | `zone: "tokyo"`, `type: "lane"` |
| **Westpark** | 1890s streetcar suburb | Deep lots, kept houses, the best-off part of the city | `affluence: 0.85`, `upkeep: 0.9` |
| **Larch Hill** | 1920s infill | Smaller lots, mixed, a corner store every few blocks | `affluence: 0.5` |
| **North Market** | 1900s market, 1987 mall | A dead retail street, the Galleria, the community college | `zone: "commercial"` |
| **South Strip** | 1950s boulevard retail | Strip malls, big boxes, car trades, the high school | `zone: "commercial"` |
| **Harbor Row** | 1942 shipyard housing | Fourplexes and SROs, vacant storefronts, cut off by Route 9 | `affluence: 0.2`, `safety: 0.25` |
| **Portside** | 1870s canneries | Warehouses, scrap yards, a shelter, the Dock Street encampment | `zone: "industrial"` |
| **The Flats** | 1950s tract, declined | Bungalows and shacks east of the strip, the poorest tract housing | `affluence: 0.25`, `safety: 0.3` |
| **East Tracts / Hillside** | 1950s to 1960s | Postwar single-family, quiet, well kept | `affluence: 0.7` |
| **University Hill** | 1958, doubled 2001 | Halls, dorms, student bars, the cheapest rent in the city with four people in it | `zone: "campus"` |

Every lot in the map carries `neighborhood`, `affluence`, `safety` and
`condition`, and those are not labels: the lot packer picks what a frontage is
used for from them (a boutique on one street and a pawn shop on another) and the
3D world paints the building by its condition. A "good area" and a "bad area" are
the same code reading different numbers.

---

## 4. The services

**Northwood Fire and EMS.** Ambulance service in Northwood was run by two funeral
homes until 1972, in hearses, with no training beyond first aid. After the
Wedgwood Hotel fire in 1973 killed nine people who were alive when the first
hearse arrived, the city moved EMS to the fire department in 1974. The first
paramedic class certified in 1977. The county and city departments merged in
2011, which is why the patch says Fire and EMS and the old-timers still say
"county" and "city" as if they were different jobs.

- **Station 1**, Alameda Boulevard at the downtown edge. Two ALS units and a BLS
  unit. The busiest house in the city and the player's quarters.
- **Station 2**, east, on the Hillside side. One ALS unit, long runs, quiet nights.
- **Station 3**, Little Tokyo. Opened in 1983 after four years of community
  pressure over response times into the lanes, which a full-size engine still
  cannot drive.
- **Fire 1** (downtown), **Fire 7** (east), **Fire 12** (Portside). Engine
  companies run first response on medical calls.

**Northwood Police.** Headquarters on the civic block, East and West division
stations. Relations with Harbor Row and the Flats are bad and have been for
thirty years, which matters on any call where staging for police is the question.

**Hospitals.**

- **Northwood Trauma Center**, county, Level I, comprehensive stroke, STEMI,
  pediatric. The ambulance entrance is on the north side. Everything bad goes
  here, so everything bad waits here.
- **West Community Hospital**, nonprofit, Level III, primary stroke, STEMI. Forty
  beds, a four-bed emergency department, and the closest hospital to half the
  city's population.
- **South Strip Urgent Care**, walk-in, no emergency department, and a steady
  source of transfer calls that should have been 911 calls an hour earlier.

---

## 5. What this means for calls

- **Harbor Row and Portside**: old people in buildings with no elevator, SRO
  rooms you cannot get a cot into, overdoses, untreated chronic disease, long
  delays before anybody called. Route 9 is a wall: watch the route, not the
  straight-line distance.
- **Little Tokyo**: the lanes. A Type III does not fit down most of them, so the
  walk-in with the cot is the call. Multi-generation households, and language is
  sometimes the first barrier.
- **Downtown**: office towers mean elevators, lobby security, and a long walk from
  the curb. Nights and weekends are bars and the street.
- **Westpark and Hillside**: cardiac calls on golf-course streets, falls at home,
  families who have already looked up what you are doing.
- **University Hill**: alcohol, falls, anxiety, and the student who waited two
  days because an ambulance costs more than their rent.
- **South Strip**: traffic. The boulevard is six lanes and nobody drives 35.
- **The Flats**: everything above, with a longer response time and fewer people
  who will meet you at the door.

---

## 6. Keeping this honest

The city exists to make the medicine land, not the other way round. Two rules:

1. **No scenario may contradict the map.** If a call happens at an address, that
   address is a building in `cityMap.js` with a type, a neighborhood and a
   condition, and the prose has to match what the player will see when they get
   out of the truck.
2. **Hardship is not scenery.** Harbor Row, the encampment, the incarceration of
   Little Tokyo's families and the people who sleep in the shelters are in this
   city because they are in every American city, and the game's job is to let the
   player treat the patient in front of them without the writing passing judgment
   on where they live.
