---
title: Doodh Dhara · Ch 15 · The milk that phoned home
track: The Architecture Atlas
date: 2026-12-23
summary: One warm evening, 62 village milk tanks go quiet, and by morning 31,000 litres are sour. The machines were healthy and there was power. So why did nobody cool the milk?
guess: A
decide: C
---

A steel tank full of warm milk stands in a village. The cooling machine beside it is healthy, and it does nothing all evening. In this chapter you'll learn how to share work between a small machine in a village and a big one in the cloud.

## Learning objectives

After reading this page, you'll be able to:

- Place each decision on the device, the gateway, the site or the cloud, by its deadline.
- Write a small control loop that is safe with no network, a broken sensor or a bad setting.
- Use a device twin, and explain desired and reported settings.
- Design store and forward: what to keep, for how long, and what to send first.
- Update thousands of machines in rings, and know when a plain cloud app is the better choice.

## In short

Here's the whole chapter in plain words.

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Doodh Dhara owns 1,900 milk chillers in villages. Each one sends its temperature to the cloud, and the cloud answers "cool" or "stop". One evening a road machine cuts a cable, and 74 villages are offline for six hours. Without an answer, each chiller waits. In 12 villages somebody turns a hand switch. In the other 62, 31,000 litres turn sour.

The network isn't the root cause, because networks always fail some day. **The decision was in the wrong place.** "Cool now?" needs an answer in seconds, and it was made 1,400 km away.

The team moves that one decision into the chiller. The cloud still sets the target, collects the readings, plans the lorries and sends updates in small rings. Next time the cable is cut, on purpose, not one litre is lost.

This card sums up the shape. The seven marks at the end are the team's own judgement for a normal case.

| Card | Edge and IoT |
|---|---|
| What it is | Small computers near the real thing decide fast. The cloud sees everything and decides slowly. |
| Best for | Machines, vehicles, buildings and places where the network can fail |
| Avoid it when | A person reads the number tomorrow, and nothing moves by itself |
| Team it suits | People who know software *and* people who can open the box |
| Where it runs | On the device, on a gateway in the same place, and in the cloud |
| Hard part | You own thousands of computers that you can't touch |
| First sign you've outgrown it | Sites need to work with each other while the cloud is away |
| Simple to build | 2 of 5 |
| Easy to change | 2 of 5 |
| Easy to test | 2 of 5 |
| Grows with load | 4 of 5 |
| Stays up | 5 of 5 |
| Fast for the user | 5 of 5 |
| Low cost | 3 of 5 |

> **Related tracks:** [No signal in the valley](#atl-c14) · [Delivery, ordering and idempotency](#messaging-delivery) · [Kafka and Event Hubs](#messaging-kafka) · [Zero trust](#sec-zero-trust)

## Words you need

These words come back many times in this chapter.

| Word | Simple meaning |
|---|---|
| IoT | "Internet of Things": machines with a sensor and a network connection |
| Device | The small computer on the machine. Here, the box on the chiller |
| Edge | Any computer close to the real thing, not in the cloud |
| Gateway | A box in the same place that connects devices to the internet |
| Control loop | Measure, decide, act, and then measure again |
| Hysteresis | Two limits, not one, so that a machine doesn't switch on and off all the time |
| Device twin | A small document in the cloud with two halves: what we want, and what the device says is true |
| Store and forward | Keep the messages on the spot, and send them when the network is back |
| Ingest | The cloud's front door, where many device messages come in |
| Event time | When it happened. *Received time* is when the cloud heard about it |
| Digital twin | A living model of the whole system, for planning and "what if" questions |
| Update ring | A small group of devices that gets a new version before the others |

## 1 · The client at the door

**Friday, 08:20. Naksha House, Bhopal, above the bicycle repair shop.**

The stairs smell of rubber and tea. Tukaram is repairing his old radio. He's been repairing it since January.

A woman comes in with a steel milk can and puts it on the table. She opens the lid. Everybody takes one step back.

"Yesterday this was the best milk in the district," she says. "Good morning. I'm Ambalika Choudhary, head of the cold chain at Doodh Dhara."

*Doodh dhara* means "stream of milk". The company buys milk from 1,900 villages. In each village stands a chiller: a steel tank with a cooling machine. Sixty families bring their milk there, twice a day.

"Do your machines break often?" asks Gargi. She's already holding her carpenter's pencil.

"Never," says Ambalika. "They're the smartest chillers in the country. They think in the cloud."

She shows a photo on her phone. A chiller, a proud man beside it, and in front of both a very large buffalo with a brass bell.

"That's the village of Amarpura. And that's Badal. *Badal* means cloud."

"The buffalo is called Cloud?" asks Nachiket.

"Yes. In the morning she walks away. In the evening she comes home. Always. But nobody can tell you *when*."

Tukaram puts down his screwdriver and looks at the photo for a long time.

These are the numbers that Ambalika brought.

| Metric | Value |
|---|---|
| Village chillers | **1,900** |
| Families who sell milk | 1,900 × 60 = 114,000 |
| Milk in a full tank | 500 litres: 220 from the morning, 280 from the evening |
| Milk each day | 1,900 × 500 = 950,000 litres |
| Milk from the animal | About 32 °C in the can |
| Target in the tank | 4 °C or less, two hours after the last can |
| Temperature message | Every 10 seconds from each chiller |
| Messages each day | 1,900 × 8,640 = 16,416,000 |
| Distance to the data centre | 1,400 km |
| Cloud bill | ₹4.1 lakh a month, illustrative (one lakh is 100,000) |

Cooling fast matters because warm milk feeds bacteria. Dairy handbooks ask for 4 °C no later than two hours after milking.

Maitreyi listens, and turns the wishes into tests. "Keep the milk cold" isn't a test. These four are.

| When… | the system must… | measured by… |
|---|---|---|
| the network is gone for 24 hours | keep the milk at 4 °C or less | pulling out the SIM card in a real village |
| 280 warm litres arrive in one evening | be at 4 °C two hours after the last can | the thermometer, on 100 tanks |
| the network comes back | deliver every stored reading, with its true time, in one hour | counting the holes in the sequence numbers |
| an update is bad | reach at most 1% of the chillers, and go back alone in 10 minutes | sending a broken version on purpose |

"The last one feels strange," says Ambalika. "Who sends a broken version on purpose?"

"Somebody always does," says Maitreyi. "I prefer to choose the day."

**Your guess.** Last night 31,000 litres turned sour in 62 villages. What will be the real cause?

- **A.** The choice "cool now" is made too far away from the milk.
- **B.** The mobile network in the villages is too weak for this many chillers.
- **C.** The cooling machines are too small for a warm evening with full tanks.

## 2 · The shape, drawn slowly

Gargi turns a big sheet of paper around. "Before we look for the mistake, let's draw how this shape should look."

An edge system has four floors. Each floor is slower than the one below it, and knows more.

```mermaid
flowchart TD
  thing["The real thing<br/>milk, motor, door"]
  dev["Device<br/>measures and acts<br/>answers in milliseconds"]
  gw["Gateway<br/>collects, stores, sends<br/>answers in seconds"]
  ing["Cloud front door<br/>ingest"]
  hot["Alerts<br/>minutes"]
  cold["History and reports<br/>hours and days"]
  twin["Device twins<br/>wishes and facts"]
  thing <--> dev
  dev <--> gw
  gw -- "readings" --> ing
  ing --> hot
  ing --> cold
  twin -- "settings and updates" --> gw
```

Follow it from the milk to the cloud.

- **The device** touches the real world. It has a sensor, a relay (an electric switch) and a small program. It must be safe when it's completely alone.
- **The gateway** stands in the same place. It speaks to all devices there, keeps their messages, and holds the connection to the cloud.
- **The cloud front door** takes messages from many devices at once. It only accepts and stores. Slow work comes later.
- **Alerts and history** are two different readers of the same messages. One is quick, the other one is complete.
- **The twins** hold one small document for each device. Settings go down through them, and facts come up.

Nachiket asks the question of the day. "So what goes on which floor?"

"Ask each decision two things," says Gargi. "*How soon must the answer come? And what breaks if it doesn't come?*"

This table is the answer for a milk chiller.

| Decision | Deadline | If the answer never comes | Floor |
|---|---|---|---|
| Stop a machine that's too hot | 1 second | The machine burns out | A simple hardware part |
| Cool now, or rest | 10 to 60 seconds | Sour milk | Device |
| Which readings to send first | Minutes | A late alarm | Gateway |
| Call a technician | 15 minutes | A bad night | Cloud, and a lamp on the box |
| Which lorry goes where | Hours | A longer drive | Cloud |
| Buy bigger tanks | Months | Some lost sales | Cloud, and a meeting |

### One request, step by step

A "request" here often starts in the cloud and ends at a machine. Let's say summer comes, and Ambalika wants all tanks a little colder.

```mermaid
sequenceDiagram
  participant A as Ambalika
  participant T as Twin in the cloud
  participant G as Gateway
  participant D as Device
  A->>T: desired: off below 2.8, version 7
  Note over G: No network today
  G-->>T: connected again
  G->>T: read the whole desired part
  T-->>G: version 7
  G->>D: new settings
  D->>D: inside my own limits? yes
  D-->>G: accepted, now using version 7
  G->>T: reported: version 7
  T-->>A: 1,896 of 1,900 chillers are on version 7
```

- Ambalika doesn't send a command. She writes a **wish**. The wish waits until the device can read it.
- After a break, the gateway reads the *whole* desired part. It must not hope for the missed messages: Azure IoT Hub, for example, doesn't keep them for a device that's offline.
- The device checks the wish. A chiller that gets "keep milk at 40 °C" must say no.
- Ambalika sees the truth: who has it, and who doesn't yet.

### Its rules

Five rules make this shape what it is. Break one, and you have a remote control with a very long cable.

1. **A decision lives where its deadline can be met without the network.**
2. **The cloud sends wishes, not commands.** Settings with a version, not "on" and "off".
3. **Every message carries the time when it happened** and a number in a row.
4. **Everything is stored before it's sent,** and deleted only after the other side says "I have it".
5. **Each device has its own identity,** and an address is never enough to be trusted.

### Its family

These relatives look similar in a drawing. The difference is who decides.

| Relative | What's different |
|---|---|
| Thin device | Sends numbers only. All thinking is in the cloud. Cheap, and helpless when alone |
| Smart device | Decides alone. The cloud gets a summary |
| Gateway edge | One box decides for many simple devices in one room |
| Site edge | A small server room in a factory or shop, with real applications in it |
| Network edge, or CDN | Servers of a web company near the user. The same word, but it's for web pages, not machines |
| Local-first app | A person's phone or laptop is the edge. See [chapter 14](#atl-c14) |

## 3 · The day it went wrong

Three years ago Doodh Dhara had ordinary chillers with a turning knob. Then they became smart.

### Why it looked right

The reasons were good, and everybody would have agreed.

- **One rule for all.** With knobs, some tanks were at 2 °C and others at 7 °C. Now every tank had the same target.
- **Quick changes.** A new target reached 1,900 villages in one minute, without any visit.
- **A cheap box.** The box on the chiller only measured and obeyed. It cost little, so it could be everywhere.
- **A safe position.** Once, an "on" command had stayed on for a night, and 600 litres froze. So a rule was added: *no command for 60 seconds means off*.

Look at the last point again. For that night, it was a good rule.

### What happened

The evening began like every other evening.

| Time | Event |
|---|---|
| Thursday 17:06 | The electricity goes off in the area for 4 minutes. The generators start |
| 17:10 | A road machine cuts a cable. 74 villages have no data connection |
| 17:11 | No command for 60 seconds. All 74 chillers switch off |
| 17:12 | The dashboard shows 3.5 °C for all of them, in green |
| 17:30 to 19:00 | Families bring 280 warm litres to each tank. The tank goes to 19.7 °C |
| 19:40 | A secretary calls: "The chiller is very quiet today" |
| 19:50 to 21:00 | In 12 villages, somebody finds a red hand switch and turns it |
| 23:10 | The cable is repaired. All chillers start again. The dashboard shows 20 °C and turns red |
| Friday 05:30 | The lorries arrive. 62 tanks are sour: 62 × 500 = **31,000 litres** |

For Doodh Dhara that's about ₹12.4 lakh of milk, in the story's own prices. For a family it's a day of work, poured onto a field.

### The war room

At 09:30 the call begins. Ambalika's milk can stands outside the window now.

```plaintext
#milk-is-warm                                              Friday

ambalika.c    09:31  74 villages lost the network. 62 lost the milk
nachiket.p    09:32  so we need a second network! satellites!!
dhananjay.r   09:32  1,900 satellite dishes. shall I write the price or will you
ambalika.c    09:34  why were 12 villages fine? same cable, same chiller
tukaram.s     09:35  I phoned one. Devgaon. an old man turned a red switch
tukaram.s     09:36  he said: "it was quiet, and the milk was warm. what else?"
maitreyi.j    09:37  a man with a thermometer beat our cloud
lopamudra.b   09:39  dashboard said 3.5 at 17:12, 18:12, 19:12 ... all evening
lopamudra.b   09:40  that wasn't a temperature. it was a memory
ambalika.c    09:41  it was GREEN
gargi.v       09:43  what does the box do when it hears nothing?
ambalika.c    09:44  it goes to the safe position. off
gargi.v       09:44  safe for whom?
ambalika.c    09:47  ... for the machine
tukaram.s     09:48  Badal also doesn't come when you call. do you still milk her?
ambalika.c    09:49  of course. we don't wait for her to give permission
gargi.v       09:50  good. write that down exactly like this
```

### You decide

It's 10:00. The network can fail again tonight. What do you do first?

- **A.** Put a second SIM card, from another phone company, in all 1,900 gateways this week.
- **B.** Write a cooling rule for the box today, and send it to all 1,900 chillers tonight.
- **C.** Give every village a paper card about the red switch today. Test the rule on 19 chillers first.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It sounds like the direct answer, but both phone companies rent the same cable in this area. The second SIM would have been dead too. And the chiller would still wait for permission, only from two directions.

**B.** The rule is right, and the hurry isn't. If there's one mistake in it, tonight all 1,900 tanks have the same mistake. Then you lose 950,000 litres, not 31,000. The boxes are also hard to reach once they stop answering.

**C.** This is the best choice. The paper card works tonight, without any software. It's what saved the 12 villages. The small test shows by Monday whether the rule cools real milk in a real tank.

</details>

## 4 · Finding the cause

Dhananjay opens a spreadsheet. Tukaram goes downstairs, borrows a motorbike from the repair shop, and drives to Amarpura.

### Step 1 · Ask one box what it did

The box keeps the last few hundred lines of its log. Tukaram copies them by cable.

```plaintext
17:09:50  temp=3.5  cmd=on     relay=ON
17:10:00  temp=3.5  cmd=on     relay=ON
17:10:10  send failed (no network)
17:11:00  no command for 60 s  -> SAFE POSITION, relay=OFF
17:40:00  temp=7.1  relay=OFF  reason=no command
18:20:00  temp=15.3 relay=OFF  reason=no command
19:00:00  temp=19.7 relay=OFF  reason=no command
23:10:20  cmd=on               relay=ON
```

- The sensor worked. The box knew that the milk was at 15 °C, and then at 19 °C.
- The relay worked. Nobody told it to close.
- The box did what it was built to do. It wrote down the problem, and waited.

### Step 2 · Compare the 12 with the 62

Two villages have the same chiller and the same cable. This chart shows their tanks from 17:00 to 23:00. The line that stays high is Amarpura. The line that comes down again is Devgaon, where the switch was turned at 19:50.

```mermaid
xychart-beta
  title "Milk temperature on Thursday evening"
  x-axis ["17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00"]
  y-axis "Degrees C" 0 --> 22
  line [3.5, 12.2, 19.7, 19.8, 19.9, 20.0, 20.1]
  line [3.5, 12.2, 19.7, 17.9, 6.8, 3.1, 3.2]
```

- Until 19:50 both lines are the same. After that, one *human* decision makes the whole difference.
- Devgaon's milk passed the morning test. The laboratory marked it "use today", because it had been warm for a time.

### Step 3 · Was it really the first time?

Maitreyi doesn't believe in first times. She counts every gap of more than 60 seconds in the last 30 days, for all chillers.

```sql
SELECT CASE WHEN gap_s < 600   THEN '1 to 10 minutes'
            WHEN gap_s < 3600  THEN '10 to 60 minutes'
            WHEN gap_s < 10800 THEN '1 to 3 hours'
            ELSE 'more than 3 hours' END  AS gap,
       count(*)                           AS times,
       count(DISTINCT chiller_id)         AS chillers
FROM   connection_gaps
WHERE  gap_s >= 60 AND started_at >= now() - INTERVAL '30 days'
GROUP  BY 1 ORDER BY min(gap_s);
```

The answer is a little frightening.

| Gap | Times in 30 days | Chillers |
|---|---|---|
| 1 to 10 minutes | 2,140 | 803 |
| 10 to 60 minutes | 310 | 214 |
| 1 to 3 hours | 41 | 38 |
| More than 3 hours | 74 | 74 |

In a month, 2,491 smaller gaps had already switched a chiller off. Mostly the tank was cold, and nobody noticed. The big evening wasn't a new problem. It was the old one, at the wrong hour.

### Step 4 · Write a deadline next to the decision

Dhananjay measures one answer on a *good* day: from the sensor to the cloud, and back to the relay. Normally it needs 0.9 seconds. The slowest 1% need 14 seconds.

"On a good day it's fine," he says. "Milk can wait 14 seconds. It can't wait six hours. The average tells you nothing here. Ask how long the *worst* day is."

### Red herring: "The electricity went off at 17:06"

Four minutes before the cable was cut, the power failed. Warm milk and no power: that explains everything, doesn't it? Three people wrote it in their first report.

Then Tukaram looked at the generators. They started after 40 seconds in all 74 villages. The logs show that the cooling machine was *running* at 17:09. And Devgaon had the same power failure, and saved its milk. So the electricity isn't the cause.

### The root cause

One sentence goes on the wall. **A decision that must be made in seconds was placed 1,400 km away, behind a network that nobody can promise.**

Three smaller things made it worse.

- **"Off" was the safe position for the machine, not for the milk.** Nobody had asked "safe for whom?" again since the frozen night.
- **The dashboard showed old numbers as new ones.** A green 3.5 °C had no age beside it.
- **The six hours were lost.** The gateway had no memory, so it threw away 74 × 360 = 26,640 readings, counted at one a minute.

Nobody did a bad job. The goal was "the same rule everywhere", and the box did that very well.

## 5 · The better shape

First the milk must be safe tonight. Then the shape can change.

### Phase A · Stop the pain

These actions are ready in three days. Each one has a price.

| Action | Side effect |
|---|---|
| A paper card on each chiller: "Quiet machine and warm milk? Turn the red switch. Stop at 3 °C." | Somebody must stand there. Some milk will get too cold |
| The dashboard shows the age of each value, and turns grey after 5 minutes | More grey, more phone calls, in the first week |
| If 10 neighbouring chillers go silent, one call goes to the duty phone | One noisy phone. Tukaram takes it himself |
| No command for 60 seconds now means "cool above 4 °C, stop at 3 °C", and not "off". First on 19 chillers, then on the others | An emergency rule: no plan for a broken sensor, no rest time for the motor. Only possible on 1,760 of the 1,900 boxes |

The other 140 boxes are too old for that. They need a visit.

### Phase B · Change the shape

Now the real work begins. It has seven parts.

**1. The control loop moves into the box.** This is the whole rule. You can run it.

```python
# chiller.py
from dataclasses import dataclass

@dataclass(frozen=True)
class Settings:
    version: int = 1
    on_above: float = 3.8     # start cooling at this temperature
    off_below: float = 3.0    # stop cooling at this temperature
    min_rest_s: int = 180     # a compressor needs a rest before it starts again

def is_safe(s: Settings) -> bool:
    """The box checks every wish of the cloud before it obeys."""
    return 1.5 <= s.off_below < s.on_above <= 4.0 and s.min_rest_s >= 120

def should_cool(temp, running, rest_s, clock_s, s: Settings) -> bool:
    if temp is None:                      # broken sensor: 20 min on, 10 min off
        return clock_s % 1800 < 1200
    if temp <= 1.0:                       # never freeze the milk
        return False
    if running:
        return temp > s.off_below
    return temp >= s.on_above and rest_s >= s.min_rest_s
```

- **Two limits** (3.8 and 3.0) stop the machine from switching on and off every few seconds. That's hysteresis.
- **The rest time** protects the compressor, the part that does the cooling.
- **A broken sensor has a plan:** cool 20 minutes, rest 10, and call a technician. A sensor can also lie, so an impossible value, or one that never moves, becomes `None` too.
- **Blind cooling can freeze the milk** in less than half an hour if the tank is half full. So a frost switch in the tank, a simple part without software, stops the motor near 1 °C.
- **The program itself can hang.** Then a watchdog, a small timer chip, restarts the box.
- There's no network call in this file. That's the most important line, and it isn't there.

**2. The cloud sends wishes through the twin.** Here's the twin of one chiller in Amarpura. The first half is what we want. The second half is what's true.

```json
{
  "deviceId": "chiller-0417",
  "desired": {
    "settings": { "version": 7, "on_above": 3.6, "off_below": 2.8 },
    "send_every_s": 60
  },
  "reported": {
    "settings": { "version": 6, "on_above": 3.8, "off_below": 3.0 },
    "software": "2.4.1",
    "tank_c": 3.2,
    "sensor": "ok",
    "last_rejected": null
  }
}
```

The two versions differ. That isn't an error. It only says: "Amarpura is still on version 6."

**3. Store and forward.** The gateway writes each reading into a small diary first. Then it sends. It deletes a line only after the cloud says "I have it".

```python
# outbox.py
import json, sqlite3, time

class Outbox:
    """A small diary on the box. Nothing is deleted before the cloud says 'I have it'."""
    def __init__(self, path=":memory:", keep=45_000):     # about 31 days, one line a minute
        self.keep = keep
        self.db = sqlite3.connect(path)
        self.db.execute("CREATE TABLE IF NOT EXISTS diary ("
                        "seq INTEGER PRIMARY KEY AUTOINCREMENT, urgent INT, body TEXT)")

    def write(self, kind, value, measured_at=None, urgent=False):
        body = json.dumps({"kind": kind, "value": value,
                           "measured_at": measured_at or time.time()})
        self.db.execute("INSERT INTO diary (urgent, body) VALUES (?, ?)", (urgent, body))
        self.db.execute("DELETE FROM diary WHERE urgent = 0 AND seq <= "
                        "(SELECT max(seq) FROM diary) - ?", (self.keep,))
        self.db.commit()

    def send(self, cloud, size=200):
        rows = self.db.execute("SELECT seq, body FROM diary "
                               "ORDER BY urgent DESC, seq LIMIT ?", (size,)).fetchall()
        if rows and cloud([{"seq": s, **json.loads(b)} for s, b in rows]):   # True = stored
            self.db.executemany("DELETE FROM diary WHERE seq = ?", [(s,) for s, _ in rows])
            self.db.commit()
        return len(rows)
```

- **Alarms go first.** After six quiet hours, nobody wants 360 old temperatures before "the tank is warm".
- **The diary has an end.** One line a minute is 1,440 lines a day. With about 200 bytes each, 30 days need 8.64 MB. When it's full, the oldest normal lines go.
- **A line can arrive twice,** when the answer "I have it" is lost. So the cloud uses device and `seq` together as a key, and ignores the second one.
- **A new disk starts again at 1.** So the key also needs a number for the diary itself. If not, the cloud takes new lines for old ones.
- **After a long cut, wait a random time** before sending. If not, 74 boxes shout together.

In a ready product, look for the same three things: disk space, a time-to-live, and what's dropped first. In Azure IoT Edge, stored messages expire when their time-to-live is too short.

**4. Two clocks for every reading.** The message carries `measured_at` from the box. The cloud adds `received_at`. Reports use the first one, and network checks use the second one. The new board has a small clock battery, because a box that starts without a network may believe that it's 1970. If the clock can't be trusted, the box says so, and the order of `seq` still helps.

**5. Updates in rings.** A new program version reaches the villages slowly. This is the plan as a file.

```yaml
# rings.yaml: who gets a new version, and when it may go on
artifact: chiller-box-2.4.2          # signed; the box checks the signature
rings:
  - { name: table,  devices: 5,    wait: 1 day }     # test tanks with water, in Bhopal
  - { name: first,  devices: 19,   wait: 3 days }    # 1 percent, near a technician
  - { name: some,   devices: 190,  wait: 5 days }    # 10 percent, all regions
  - { name: rest,   devices: 1691, wait: 10 days }   # not on a festival day
go_on_only_if:
  - tanks_above_4c_two_hours_after_last_can == 0
  - boxes_that_went_back == 0
  - boxes_silent_after_update <= 1
on_the_box:
  slots: 2                           # new version in slot B, old one stays in slot A
  back_to_old_if: no healthy report in 10 minutes
```

The numbers fit: 19 + 190 + 1,691 = 1,900. If the new version can't start, the box returns to the old slot *alone*, without a visit.

Settings don't wait 19 days. They may go to everybody at once, because `is_safe` in the box refuses a dangerous one.

**6. Security for a computer that stands in a field.** Anybody can open this box with a screwdriver.

- Each box has **its own key**, kept in a security chip if possible. No shared password. ETSI's basic standard for consumer IoT asks for the same: no universal default passwords.
- The box calls the cloud. **Nobody can call the box.** There's no open door in the village network.
- One stolen box can be **shut out alone**. It can only write its own readings and read its own twin.
- The box runs only **signed** updates.
- The limits in `is_safe` are also a guard. Even somebody who steals the cloud account can't ask for warm milk.

**7. A plain front door in the cloud.** Each box now sends once a minute, and at once when something is wrong. That's 1,900 × 1,440 = 2,736,000 messages a day, 83% fewer than before. One stream stores all of them. The alert job and the history read from it separately. Later, the planning team builds a **digital twin** on top: tanks, roads and lorries in one model. No milk waits for it.

> **Wait, why this?** Why not keep everything in the cloud and simply buy a better network? Because you'd pay every month for a smaller chance, and the chance never becomes zero. A rule in the box costs once. But the other option is better when *nothing happens* without the cloud. A price screen, a report or a door counter can wait. There, a thin device is cheaper, easier to update and safer to lose.

### The design after

The new drawing has the same boxes. But look where the word "decides" is now.

```mermaid
flowchart TD
  subgraph village["In the village, works alone"]
    tank["Tank, sensor, compressor"]
    box["Chiller box<br/>decides cool or rest"]
    sw["Red hand switch"]
    gw["Gateway<br/>31-day diary, own key"]
  end
  subgraph cloud["In the cloud, 1400 km away"]
    ing["Front door<br/>one stream"]
    alert["Alerts<br/>also for silence"]
    hist["History"]
    twin["Device twins"]
    plan["Digital twin<br/>lorry plans"]
  end
  tank <--> box
  sw --> tank
  box <--> gw
  gw -- "readings, alarms first" --> ing
  ing --> alert
  ing --> hist --> plan
  twin -- "wishes, updates in rings" --> gw
```

"No network" isn't a special state of the box now. For the milk, it doesn't exist any more.

### Did it work?

Ten weeks later the team does a test that Ambalika calls "Badal evening". They cut the data connection of the same 74 villages, on purpose, from 17:10 to 23:10. Every tank has a guard with a thermometer and a phone.

| Measure | Before | After |
|---|---|---|
| Sour milk in a six-hour cut | 31,000 litres | **0 litres** |
| Warmest tank two hours after the last can | 19.9 °C | 3.9 °C |
| Readings lost in the cut | 26,640 | 0, all arrived within 34 minutes |
| Messages a day | 16,416,000 | 2,736,000 |
| Cloud bill a month, illustrative | ₹4.1 lakh | ₹1.5 lakh |
| Time to change the target everywhere | 1 minute | 1 minute online, "when it wakes up" for the rest |
| Time to change the *program* everywhere | 1 minute | **19 days** |

Some things got worse, and the team says so.

- **Changing the rule is slow now.** It was one file. Now it's 1,900 programs and a ring plan.
- **The new boards cost ₹2,600 each,** so ₹49.4 lakh in total. The cloud saving alone is ₹2.6 lakh a month. It needs 19 months to pay that back.
- **Somebody had to carry them.** The lorry drivers brought the boards, and the village secretaries plugged them in. The 140 old boxes needed a technician.
- **Two versions run side by side** for weeks, and the cloud must understand both.

"Nineteen months," says Dhananjay. "Or four more evenings like that Thursday. Choose your own calculator."

## 6 · Same shape, five other places

The same four floors stand in very different buildings. In one of them they shouldn't stand at all.

### Scenario 1 · Factory: the biscuit with a broken corner

A camera looks at 900 biscuits a minute. A small air jet must push out each broken one, about 80 milliseconds later. A picture can't travel to the cloud and back that fast, at least not every time. So the picture model runs on a computer beside the belt.

What changes: the "rule" is a trained model, not two limits. The cloud trains it and sends new versions in rings, one belt at a time. The edge keeps all broken biscuits and a small sample of good ones, and sends those pictures at night.

What to watch: the light changes with the season, and the model slowly gets worse. Count the rejected biscuits each hour. If the share jumps, a person looks. And if the computer dies, let the belt go on. A broken biscuit is cheaper than a stopped belt.

### Scenario 2 · Personal health: the hearing aid

A hearing aid must clean the sound in a few milliseconds. If it's slower, the wearer hears an echo of their own voice. The battery is smaller than a coin. Here the device floor does almost everything, and the "gateway" is the owner's phone.

What changes: there's no useful cloud in the control loop at all. The phone app changes programs: restaurant, street, music. The hearing clinic can write new settings as a wish, and the device takes them at the next connection. The device has its own loudness limit that no setting can pass.

What to watch: updates. Never update while it's worn. Do it in the charging box at night, with two slots. Health data is private, so send only what the clinic needs, and only when the owner agrees.

### Scenario 3 · Science: the weather mast on the mountain

A research team has 28 masts above 4,000 metres. Each one measures wind and snow every second. The satellite link is slow, and costs money for each kilobyte. In winter a mast can be silent for nine days.

What changes: the edge makes *summaries*. It sends one small line an hour: average, highest, lowest. The full data stays on a card, and somebody collects it in summer.

What to watch: power is the real limit here, not the network. A mast that sends too often is empty by January. Let the box choose: below 30% battery, measure less and send once a day.

### Scenario 4 · Public transport: eighty buses, one cable

An electric bus depot has 80 buses and one power line. If all buses charge at full speed at 22:00, the line is overloaded. Something must share the power every few seconds, all night.

What changes: this is a *site edge*. The decision needs all 80 chargers, so one device can't make it. A small server in the depot shares the power. The cloud knows tomorrow's timetable, and sends a wish: "bus 12 must be full at 05:10".

What to watch: the depot server is now one box for everybody. So each charger needs its own fallback. If it hears nothing for a minute, it goes down to a low, safe speed, so that 80 low speeds together still fit the line. Test it: turn the server off on a normal Tuesday.

### Scenario 5 · City museum: twenty-six sensors and a big offer

A museum wants to watch the damp air near old paintings. A supplier offers gateways, a local rule engine, twins and update rings. It looks like the milk case: sensors, a limit, something precious.

But ask the two questions. *How soon must the answer come?* The air changes over hours, and a person walks over and opens a cupboard. *What breaks if it's late?* Nothing, for half a day. And no machine is switched by the software.

So this shape is wrong here. The better choice is small: 26 battery sensors that send straight to a ready cloud service every 15 minutes, one alert by e-mail, and a simple table for the yearly report. What to watch is only silence: an alert when a sensor hasn't spoken for three hours. If the museum later lets software control the air machine, open this page again.

## 7 · A new page in the Atlas

**A Thursday in the next season, 18:30. Amarpura.**

The team has come to see the last ring go out. The chiller hums. Ambalika holds a thermometer in one hand and a phone in the other.

Then the phone loses its signal. All of them do. Not a test this time.

Nobody runs. The families pour their milk, one can after the other. The machine hums on. On the box, a small yellow lamp says *I'm alone, and I'm fine*.

At 20:05 it's dark, and the milk is at 3.4 °C. From the road comes a sound: *tong, tong, tong*. It's a brass bell.

"Badal!" says the proud man from the photo. "Look at the time!"

"Did you wait for her?" asks Tukaram.

"For what? She has her work and I have mine." He gives the buffalo a friendly push. "She always comes home. She's just not a clock."

Back in Bhopal, Nachiket stands in front of the Atlas. "Should a new device decide at the edge or in the cloud? I'd say it depends…"

Everybody looks at the jar. He holds a coin over it, and thinks.

"It depends on the *worst day*. If the answer is needed before the network can fail and come back, the device decides. If the answer can wait for that, the cloud decides, because it's easier to change."

He puts the coin back into his pocket. Gargi writes the page with her carpenter's pencil.

> **Edge and IoT.** Fits: things that move, cool, turn or open, where the network can fail. Costs: thousands of small computers that you can't touch. The cloud may wish. The box decides, and tells the truth later. *Call your cloud Badal. She always comes home, but don't let the milk wait for her.*

Under the text they glue the photo. The buffalo looks straight into the camera.

Ambalika packs her thermometer. "One more thing, not milk. We sell to a chain of 380 shops, Bazaar Bharat. I asked them how many of our packets they sold last Tuesday." She opens an e-mail. "Their finance office gave me one number. Their screen on the wall gave me another."

"Which one is right?" asks Lopamudra. Her pen is already on a name tag.

"They're having a meeting about that. It's the third one."

**→ Next: [Chapter 16 · Two truths about Tuesday](#atl-c16)**

## When to choose it, and when not

Read the first column, and count your ticks. More than two ticks in the second column, and this shape is worth a look.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Deadline of the decision | Seconds or less, every day of the year | Minutes or hours: thin sensors and a simple cloud app |
| What the software does | It moves something real | It only shows numbers: [event-driven](#atl-c08) or a plain web app |
| Network | Fails, is slow, or is paid by the kilobyte | Always there, and a gap hurts nobody |
| Who works at the edge | A machine | A person with a phone: [local-first](#atl-c14) |
| Your people | Somebody can visit, open and replace a box | Nobody can: buy a complete service |

The first signs that you've outgrown it are easy to hear:

- **"Can site A ask site B?"** Sites start to need each other while the cloud is away. Next step: a site or regional edge, with a clear owner for each piece of data.
- **"Which version is out there?"** Nobody can say. Next step: stop new features, and build proper device management.
- **"The box is full."** Ten applications want to run on one gateway. Next step: a site edge with containers.

## Use it in your own project

Here's a Monday list. It needs a whiteboard, one device and one brave person.

- [ ] Write down every decision of the system. Beside each one, write a deadline.
- [ ] For each one, ask what happens after six hours of silence. Ask "safe for whom?"
- [ ] Pull out the network cable of one real device for an hour. Watch the *thing*, not the screen.
- [ ] Show the age of every value on your dashboard.
- [ ] Find out how a bad update goes back. If the answer is "by car", write down the number of cars.

Copy this decision record, and change the names and numbers.

```markdown
# ADR 015: The chiller box decides when to cool

Status: accepted · Date: 2026-06-29 · Owner: cold chain team

## Context
"Cool or rest" needs an answer within 60 seconds, every day.
The mobile network has gaps: 2,565 gaps over 60 s in 30 days, the longest 6 hours.

## Decision
The rule runs on the device. The cloud sends settings through the twin.
The device refuses settings outside its own limits (1.5 to 4.0 degrees).
Readings are stored for about 31 days and sent when a network is there.

## Consequences
+ Milk stays cold without a network.
- A new program needs 19 days in four rings.
- 140 old boxes need a visit. Boards cost 49.4 lakh rupees (illustrative).

## When we look again
Tanks must share cooling with each other, or an update fails in two rings.
```

A **fitness function** is a small automatic check that guards one quality of a design. This one runs before every release. It plays a whole evening with no network, and looks at the milk.

```python
# test_offline.py
from chiller import Settings, should_cool

def evening(cooling_kw, s=Settings(), hours=6):
    """17:10 to 23:10 with no network at all. One step is 10 seconds."""
    litres, temp, running, rest, seen = 220.0, 3.5, False, 999, []
    for t in range(0, hours * 3600, 10):
        if 1200 <= t < 6600:                      # 17:30 to 19:00: 280 litres at 32 degrees
            add = 280 / 540
            temp = (litres * temp + add * 32) / (litres + add)
            litres += add
        now = should_cool(temp, running, rest, t, s)
        rest = 0 if running and not now else rest + 10
        running = now
        temp += (0.06 - (cooling_kw if running else 0)) * 10 / (litres * 3.9)
        seen.append(temp)
    return seen

def test_milk_is_cold_two_hours_after_the_last_can():
    seen = evening(cooling_kw=6)
    assert max(seen[1380:]) <= 4.0                # 21:00 and later
    assert min(seen) > 1.0                        # and never frozen
```

This tests the *rule*, not the steel. The real proof is still a real tank and a pulled cable.

These tools fit the parts. Names and features change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Connection and twins | IoT Hub | An MQTT broker such as Mosquitto, and a settings table | One HTTPS call an hour that asks for settings |
| Programs on a gateway | IoT Edge, or IoT Operations for a site with Kubernetes | EdgeX Foundry, or containers | One service that starts with the box |
| Updates | Device Update for IoT Hub | Mender, RAUC or SWUpdate | A signed file and two slots |
| Ingest | Event Hubs, or IoT Hub's own endpoint | Kafka | One table with a good key |
| Local store | IoT Edge hub | SQLite | SQLite. Really |

## In plain English

Think of a grandmother who cooks for a big family. Her son lives in another city, and he knows a lot about food.

In the first version, she phones him for each step. "The oil is hot. Shall I put in the onions?" When he answers, it works very well. All meals in the family taste the same. Then one day his phone is off. She stands in front of the smoking pan and waits. The dinner burns, and the best cook of the family is *right there*.

In the second version, he sends her a letter once a month. "Less salt, please, the doctor said so." She reads it, says "that's reasonable", and cooks. She writes down what she made. On Sunday, when the phone works, she tells him the whole week.

The letter is the twin. Her notebook is store and forward. And her own eyes on the pan are the control loop.

**Where this example does not fit.** A grandmother learns alone, and a chiller doesn't. And you have one grandmother. With 1,900 of them, a wrong letter is a much bigger evening.

## How to use this in an interview

These sentences show that you've thought about real machines.

- "I place each decision by its deadline and by the worst day of the network, not by the average."
- "The cloud sends desired state with a version. The device reports what it really uses. I never send 'on' and 'off' across the internet."
- "I ask what the safe position is, and for whom. For a motor it's off. For milk, or for a fan in a tunnel, off is the danger."
- "Every reading has event time, received time and a sequence number. So late data and holes are visible."

This table shows how the same question gets a weak or a strong answer.

| Red flag | Strong answer |
|---|---|
| "The cloud is 99.9% available, so it's fine" | "The cable in the village isn't. I design for six hours without it" |
| "We update all devices at night" | "First 1%, then 10%, then the rest, with a stop rule and an automatic way back" |
| "The dashboard was green" | "I show the age of each value. Silence is also an alert" |
| "Edge is always better, it's faster" | "Edge code is harder to change. What can wait should stay in the cloud" |

**Follow-up:** "The device was offline for ten days, and its clock is wrong. How do you order its readings?" *Answer:* Inside one device, the sequence number gives the order. For the time, note the clock's error at the first contact: cloud time minus device time. If the clock ran without a restart, correct the readings by that error, and mark them as "corrected". If it restarted, only the order is sure.

## Check your understanding

Try each one before you open the answer.

1. Why was "no command means off" a good rule once, and a bad one on Thursday?
<details><summary>Answer</summary>
It was made after a night when the "on" command stayed on, and 600 litres froze. It protects the machine and prevents too much cooling. With 280 warm litres in the tank, "off" is the most dangerous position. A safe position depends on the situation, so the device needs its own temperature rule.
</details>

2. What's the difference between a device twin and a digital twin?
<details><summary>Answer</summary>
A device twin is a small document for one device: desired settings and reported facts. A digital twin is a model of a bigger system, such as tanks, roads and lorries, that you use for planning and "what if" questions.
</details>

3. Which shape would you pick, and why? A swimming pool has a pump for water cleaning. The software changes its speed every 20 seconds. The internet in the building fails about once a month.
<details><summary>Answer</summary>
Edge. The deadline is 20 seconds, the software moves something real, and the network does fail. A small controller at the pump holds the rule. The cloud holds the target, the history and the alerts. Also give the pump a safe speed for a broken sensor.
</details>

4. Which shape would you pick, and why? A company wants to count visitors at 12 office doors, for a monthly cleaning plan.
<details><summary>Answer</summary>
Thin sensors and a simple cloud service. Nobody needs the number in seconds, and nothing moves. If a day is missing, the plan is almost the same.
</details>

5. Which shape would you pick, and why? Field engineers fill in long inspection forms in a tunnel without signal.
<details><summary>Answer</summary>
Local-first, from chapter 14. The edge here is a person with a tablet, not a machine with a control loop. The hard problem is two people changing the same form, not a deadline in seconds.
</details>

6. A gateway stores readings for 24 hours. A festival weekend and a broken cable mean 70 hours without a network. What's lost, and what would you change?
<details><summary>Answer</summary>
The first 46 hours are lost, because old lines are dropped first. Make the diary longer: at one small line a minute, 30 days need only 8.64 MB. If the disk is tiny, keep summaries for old hours, and never drop alarms.
</details>

7. Why does the device check a setting that comes from its own cloud?
<details><summary>Answer</summary>
Because a person can type a wrong number, a program can have a bug, and an account can be stolen. The device is the last one that can say no, and it reports what it refused.
</details>

8. The first ring has 19 chillers. One is silent after the update, and the others are fine. The rule allows one silent box. What do you still do?
<details><summary>Answer</summary>
Find out why, before the next ring. One of 19 is about 5%, and 5% of 1,900 is 95 villages. If the reason has nothing to do with the update, write it down and go on.
</details>

## Key takeaways

- Place each decision by two questions: how soon is the answer needed, and what breaks if it never comes?
- The network's worst day is part of your design. The average day isn't enough.
- The cloud writes wishes with a version. The device checks them, decides, and reports what's true.
- Ask "safe for whom?" about every safe position.
- Store first, send later, alarms first. Give each reading its own time and number.
- A fleet is the real price of the edge: identities, rings, two slots and visits.
- If nothing moves and a person reads the number tomorrow, choose a simple cloud app.

## What next?

The next chapter leaves the village and goes into an office, where one Tuesday has two sales numbers: [Chapter 16 · Two truths about Tuesday](#atl-c16).

If you want to go deeper, these pages help:

- [Chapter 14 · No signal in the valley](#atl-c14): the same problem when the edge is a person.
- [Delivery, ordering and idempotency](#messaging-delivery): why messages come twice, or late.
- [Zero trust](#sec-zero-trust): how to trust a box that stands in a field.

Two questions for your team:

1. Which of our decisions would still be right after six hours without a network?
2. Which screen of ours shows an old number as if it were new?

All shapes and chapters are on the [map of the Atlas](#atl-story).

## Sources

- Tetra Pak, Dairy Processing Handbook, collection and reception of milk: https://dairyprocessinghandbook.tetrapak.com/chapter/collection-and-reception-milk
- FAO, village milk collection centres and cooling: https://www.fao.org/4/x6931e/X6931E03.htm
- Microsoft Learn, understand and use device twins in IoT Hub: https://learn.microsoft.com/azure/iot-hub/iot-hub-devguide-device-twins
- Microsoft Learn, IoT Edge offline capabilities: https://learn.microsoft.com/azure/iot-edge/offline-capabilities
- Microsoft Learn, Azure IoT Operations overview: https://learn.microsoft.com/azure/iot-operations/overview-iot-operations
- Microsoft Learn, Device Update deployments and rollback: https://learn.microsoft.com/azure/iot-hub-device-update/device-update-deployments
- ETSI, consumer IoT security (EN 303 645): https://www.etsi.org/technologies/consumer-iot-security
- InfoQ, fitness functions for architecture: https://www.infoq.com/articles/fitness-functions-architecture/
