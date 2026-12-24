LabFilm.kit("sd-load-balancing", `
# sd-load-balancing | 🛒 | Three tills, / one long queue
@title 🛒 🛒 🛒
- Three tills are open. One has a long queue, and one sleeps. Why? {hop 1}
@scene home night | Priya, creator
- Priya has paint on her hands. 300 hoodies wait for the live sale. {table 🎨📱👕}
Priya: Two minutes left, and 2,600 people are here! {sign ⏳ 00:02:00}
- In Pune there's one server. And its disk is full. {alarm}
Priya: Hello? Can anybody see me? {look priya}
- For 41 minutes, nobody can see her. {alarm off} {dark}
@map x 👥 Viewers > l ⚖️ Balancer > a 🖥️ Server 1 ; l > b 🖥️ Server 2 ; l > c 🖥️ Server 3
- So now there are three, and a load balancer. It shares out the work. {x>l hello} {hot l}
- One for you, one for you, and one for you. {l>a 1} {l>b 2} {l>c 3}
@bars Open connections, some months later | Server 1 = 3900 = 3,900 | +Server 2 = 1500 = 1,500 | +Server 3 = 100 = 100
- But live viewers stay for hours. After a restart, server 1 has 3,900. {hot 1}
- And server 3 is asleep. {show 2} {show 3} {hot 3}
@stall
j: But it was fair! Everybody got a turn!
p: One buys salt, and one buys for a wedding. Is that fair? {table 🧂🛒}
@decide One till is full, one is empty | 🛒
- Now you. The viewers stay for hours. How should the balancer choose?
A Always take turns = It counts who came, not who is still there. C is better: look for the shortest queue.
B Make server 1 bigger = It fills up too, and server 3 still sleeps. C is better: look for the shortest queue.
C* Take the emptiest server = Good choice! Each new viewer goes where the fewest people are.
@place | 🧮 Fewest first | +⏰ Time limit | +🩺 Health check
- That helps the new ones. The old ones stay where they are. {hot 1}
- So after 30 to 60 minutes, each one connects again. {show 2}
- And a sick server gets no work at all. {show 3}
- So look how long the work stays. {rule Equal turns | are not equal work.}
@scene home night | Priya, creator
Priya: Eight o'clock. And you're all still here! {table 🎨📱👕} {hop priya}
@lesson 🛒 | Never have only one. | Look how long people stay. | Go to the shortest queue
r: Short visits can take turns. For long ones, count who is still there.
p: And never stand behind the wedding family! {hop thing}
- On the page, you run that Saturday again, with three servers.
`);
