LabFilm.kit("net-story", `
# net-story | 🦷 | The dentist / who only waits
@title 🦷 💺
- The waiting room is full. But inside, the dentist's drill is silent. What's he doing? {hop 2}
@stall
r: My first day at ParcelPath. At lunch time, the tracking page needed 14 seconds. {sign 🐌 14 seconds}
j: Then the computer was working too hard!
r: No. The processor was only 18 percent busy. {sign 😌 Only 18% busy}
p: My dentist gives the injection. Then he stands there until my tooth sleeps. {table 🦷💉}
p: Outside, ten people hold their cheeks!
@map a 👥 Requests > b 🧑‍🔧 Workers > c 🚚 Carrier
- Each request needs a worker. The worker calls a delivery company. {a>b where?} {b>c ask}
- A new piece of code made him stand and wait for the answer. {hot b} {sign He stands and waits}
- Soon all workers were waiting. New requests stood in a queue. {no b} {num 14 | seconds for one answer}
@compare 📊 The graphs | 🪑 The queue
- Waiting needs no power. So the graphs looked calm. {left Processor: calm} {left Memory: normal}
- But thousands stood in a queue that nobody watched. {right Thousands waiting} {right On no graph}
@decide The service is quick again | 🩹
- Now you. The old version is back, and all is calm. What comes next?
A Find who did it = Then people hide their mistakes. B is better: fix the system.
B* Build a check that stops it = Good choice! The next person can't make the same mistake.
C Nothing, it works again = Until the busy week comes. B is better: build a check that stops it.
@place 1 | 🧍 Stand and wait | +🔔 Call me | +📊 Show the queue
- The better way: the worker serves others until the answer comes. {show 2} {no 1} {ok 2}
- And put the queue on a graph. It costs a little work, once. {show 3}
- Waiting can look like resting. So watch the queue. {rule Waiting looks like resting. | So watch the queue.}
@lesson 🦷 | Calm isn't always healthy. | Fix the system, not the person. | Next patient, please!
r: A calm processor can hide a long queue.
j: And we fix the system, not the person.
p: I told my dentist: my tooth sleeps alone. Please look at the others! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
