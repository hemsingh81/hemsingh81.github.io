LabFilm.kit("k8s-containers", `
# k8s-containers | 🎭 | A costume / is not a wall
@title 🎭 🧱
- Somebody wears a costume. Is he another person now? Containers play the same game. {hop 1}
@stall
r: One Wednesday, Shekhar wrote: somebody broke out of a container! {sign 🚨 A breakout?}
r: He wanted to take the whole cluster off the network. {sign Take it off the network?}
j: But a container is a small computer in a computer. How can you get out?
p: My nephew wears a police costume for the school play. He's still my nephew. {table 🎭👮}
@map a 🧺 Basket > k 🐧 Linux core ; b 📦 Orders > k ; c 📚 Catalog > k
- That's it. A container is an ordinary program, in a costume. {hot a}
- All of them run on one Linux core, the kernel. {a>k ask} {b>k ask} {c>k ask}
- So Shekhar only saw a normal program, not a breakout. {ok k} {sign ✅ No breakout}
@place | 👓 What it sees | ⚖️ What it uses | 🥞 Its files
- The costume has three parts. The first limits what the program sees. {hot 1}
- It believes that it's alone. {bubble 1 I'm alone here!}
- The second limits processor and memory. Too much memory, and it's stopped. {hot 2}
- The third gives it its own files, in layers. {hot 3}
@decide A customer sends you code. You don't know it | 📩
- Now you. You must run this unknown code. Where do you put it?
A* In its own virtual machine = Good choice! A virtual machine has its own core. That's a real wall.
B In a normal container = It would share the core with your other programs. A is better: give it its own machine.
C In a very small container = Small is good, but the core is still shared. A is better: give it its own machine.
@compare 🎭 Container | 🧱 Virtual machine
- A container is light and quick, because it brings no core. {left Light and quick}
- But one bug in the shared core can touch everybody. {left One shared core}
- A virtual machine is heavier, with a stronger wall. {right Heavier} {right Its own core}
- So never run as the all-powerful user. {rule A container is a program, | not a small computer.}
@lesson 🎭 | A container is a program. | All containers share one core. | Unknown code needs a wall
r: A container is an ordinary program with a limited view.
j: And all of them share one Linux core.
p: So a police costume doesn't make a police station! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
