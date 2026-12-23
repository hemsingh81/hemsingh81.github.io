LabFilm.kit("sd-load-balancing", `
# sd-load-balancing | 🛒 | Three tills, / one long queue
@title 🛒 🛒 🛒
- Three tills are open. One has a very long queue, and one sleeps. Why? {hop 1}
@stall
r: We had three servers, and a load balancer in front. It shares out the work. {sign Who takes the next one?}
r: One server was full. Another had nothing to do. {sign One full, one asleep}
j: But it gave them work in turn! One for you, one for you. That's fair!
p: Is it fair, if one customer buys salt, and one buys for a wedding? {table 🧂🛒}
@map x 👥 Viewers > l ⚖️ Balancer > a 🖥️ Server 1 ; l > b 🖥️ Server 2 ; l > c 🖥️ Server 3
- Taking turns is good for short requests. They come, and they go. {x>l hello} {l>a 1} 
- But live comments keep a connection open, for hours. {sign Open for hours}
- After a restart, server 1 had 3,900 connections. Server 3 had only 100. {num 3,900 | here, and 100 there} {shake a}
- And nothing moved, because the balancer chooses only at the start. {still a} {hot a}
@decide One till is full, one is empty | 🛒
- Now you. Connections stay open for hours. How should the balancer choose?
A Always take turns = It counts who came, not who is still there. B is better: look for the shortest queue.
B* Take the one with the fewest = Good choice! Each new connection goes to the emptiest server.
C Buy a bigger server 1 = It fills up too, and server 3 still sleeps. B is better: send new ones to the emptiest.
@place | 🧮 Fewest first | +⏰ A time limit | +🩺 A health check
- Fewest first helps with the new ones. But the old ones stay. {hot 1}
- So after 30 to 60 minutes, each one must connect again. The load becomes even. {show 2}
- And the balancer asks each server: are you well? A sick one gets no work. {show 3}
@compare ⚡ Short visits | ⏳ Long visits
- For short visits, take turns. It's simple. {left Take turns}
- For long ones, take the fewest. The price is some extra connecting. {right Fewest first} {right Connect again}
- So look at the visits first. {rule Equal turns | are not equal work.}
@lesson 🛒 | Look at the kind of traffic. | Long visits need another rule. | Go to the shortest queue
r: For short requests, taking turns is fine.
j: For long ones, I choose the server with the fewest.
p: And never stand behind the wedding family! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
