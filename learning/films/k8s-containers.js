LabFilm.kit("k8s-containers", `
# k8s-containers | 🎭 | A costume / is not a wall
@title 🎭 🧱
- Somebody puts on a costume. Is that a new person now? {hop 1}
@stall
p: My nephew plays a policeman at school. Yesterday he wanted to arrest me! {table 🎭👮}
j: Funny. But a container is a real small computer, right?
r: Many people think so. One Wednesday, it nearly stopped a cluster. {sign 📅 Wednesday, 11:15}
@scene office | Sanjay, security engineer ; Kavita, architect
Sanjay: Somebody broke out of a container! I'm taking the cluster off the network. {alarm}
Kavita: Give me ten minutes. Does it have full power over the machine? {look kavita}
Sanjay: No. {look sanjay}
Kavita: Can it see the machine's own files?
Sanjay: No. So what did I see? {alarm off}
@map a 🧺 Basket > k 🐧 Linux core ; b 📦 Orders > k ; c 📚 Catalogue > k
- A container is an ordinary program in a costume. {hot b}
- It has its own name and its own files. It thinks it's alone. {sign 🎭 I'm alone here!}
- But all of them ask the same Linux core. {a>k ask} {b>k ask} {c>k ask}
- Sanjay saw the boss of one costume, not of the machine. {ok k} {sign ✅ No breakout}
@decide Suppliers send their own programs | 📩
- Now you. You must run programs that nobody here has checked. Where?
A* Each in its own small machine = Good choice! It has its own core. That's a real wall. It costs memory, and it starts more slowly.
B In a normal container = It shares the core with your shop. A is better: a small machine of its own.
C In a very small container = Small is good, but the core is still shared. A is better: a machine of its own.
@place | 🙅 Not the boss | 🔒 Locked files | 🚫 No full power
- The alarm was wrong. The worry wasn't. {hop 1}
- So now, no shop program runs as the boss. {ok 1}
- Its files are locked, and full power is forbidden. {ok 2} {ok 3}
- Because one bug in the core can touch everybody. {rule A costume hides you. | It doesn't lock the door.}
@scene office | Sanjay, security engineer ; Kavita, architect
Sanjay: I nearly pulled the plug because of a costume. {shake sanjay}
Kavita: You asked first. Now three questions are enough. {sign 📋 Three questions}
@lesson 🎭 | A container is a program. | All of them share one core. | A costume is no police station
r: A container is a program with a limited view.
j: And they all share one Linux core.
p: My nephew is in pyjamas now. So I'm a free man! {hop thing}
- On the page, you find that program on the machine, with its two numbers.
`);
