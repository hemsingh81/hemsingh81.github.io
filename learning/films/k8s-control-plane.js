LabFilm.kit("k8s-control-plane", `
# k8s-control-plane | 🥁 | The drummer / next to the baby
@title 🥁 👶
- A drummer moves in next to a sleeping baby. Both are nice. Will it work? {shake 2}
@stall
r: At a quarter to two at night, Indira's phone woke her. {sign 📱 01:45}
r: Customers couldn't pay. A nightly report had started, with 40 pods. {sign 40 pods at once}
j: Then the report had a bug!
p: My neighbour plays the drum very well. Only not next to a baby. {table 🥁👶}
@map y 🙋 You > d 🚪 API server > s 🧭 Scheduler ; d > m 🖥️ Machine
- How does work find its machine? You tell your wish to the API server, the only door. {y>d wish}
- The scheduler looks for a machine with room. {d>s where?} {hot s}
- Then an agent on that machine starts the work. {d>m start} {ok m}
- It counts only the room that you asked for. {sign It counts what you asked for}
@place 1 | 📒 Name service | +🥁 Night report | +💳 Payment
- On one machine sat the name service. It finds every address. {hot 1}
- Then the big report came next to it, and memory got short. {show 2} {shake 1}
- The name service used more than it asked for. So it had to go. {no 1}
- And payment couldn't find its way. {show 3} {bubble 3 Where's the bank?}
@decide The report must run every night | 🌙
- Now you. The report is useful, but it hurts the others. What do you do?
A Stop the report = Then nobody checks the orders of the day. B is better: give it its own machines.
B* Give it its own machines = Good choice! There it can be loud, and the shop sleeps well.
C Start it an hour later = Then the phone rings an hour later. B is better: give it its own machines.
@compare 👶 Quiet group | 🥁 Loud group
- So we make groups of machines. The helpers of the cluster get their own. {left Cluster helpers}
- The report gets another one, with a limit. {right Night report} {right With a limit}
- It costs a few more machines. {right More machines}
- But one loud job can't wake everybody. {rule Keep noisy work | away from quiet helpers.}
@lesson 🥁 | One door for every wish. | Work goes where it asked for room. | Loud work lives apart
r: Every wish goes through one door, the API server.
j: The scheduler counts what we ask for. So we ask honestly.
p: And my drummer got his own house. The baby says thank you! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
