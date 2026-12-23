LabFilm.kit("k8s-story", `
# k8s-story | 🐘 | The elephant / wants breakfast
@title 🐘 🎁
- Somebody gives you an elephant. It's strong, and it's yours. What does it eat? {hop 1}
@stall
r: This is the story of CloudCart, an online market with 30 services. {sign 🛒 30 services}
r: They move to AKS, that's Kubernetes on Azure. It runs programs on many machines. {sign ☸️ Kubernetes on Azure}
j: Great! Then Kubernetes does everything for us.
p: My cousin got an elephant once. Very strong. And hungry every morning! {table 🐘🍌}
@compare 💪 It's strong | 🍌 It's hungry
- AKS gives you full control: network, storage, safety, speed. {left You choose everything}
- But then you have to choose everything, too. {right You must choose}
- What you don't choose gets a default, a setting that's already there. {right Or a default decides}
@place | 🐳 Huge image | 🔑 Open secret | 💾 Lost disk
- In this story, each trouble starts with a default, or a choice that nobody understood. {hop 1}
- An image, the packed program, is far too big. So new copies start slowly. {no 1}
- A password lies in the shared files. {no 2}
- And a disk is gone after one quick repair. {no 3} {sign Nobody chose this}
@decide A team has one small web app and no platform people | 🧑‍💻
- Now you. The small team asks: do we need AKS too? What do you say?
A Yes, everybody uses it = Then they feed an elephant to carry one bag. B is better: something simpler.
B* No, take something simpler = Good choice! Azure Container Apps does this job with less work.
C Yes, to learn it = Learning is good, but not with waiting customers. B is better: something simpler.
@map a 😟 Trouble > b 🔍 Inside > c ⚖️ Limits > d 🛠️ Commands
- Each chapter goes the same way. First, something breaks. {hot a}
- Then you look inside, and you see why. {a>b why?} {ok b}
- Then you learn when to use it, and when not. {b>c when?} {ok c}
- At the end come the real commands. {c>d how?} {ok d}
- So ask each time: who chose this? {rule Full control means | you must choose.}
@lesson 🐘 | AKS is strong. | It needs care every day. | Small job? Take a small tool
r: AKS is strong, and it gives you full control.
j: But full control means work, every day.
p: So for one bag of bananas, I take my bicycle! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
