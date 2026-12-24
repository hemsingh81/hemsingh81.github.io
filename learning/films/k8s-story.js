LabFilm.kit("k8s-story", `
# k8s-story | 🐘 | The elephant / wants breakfast
@title 🐘 🎁
- Somebody gives you an elephant. It's strong, and it's yours. What does it eat? {hop 1}
@scene office | Ritu, platform team lead ; Kavita, architect
- Monday morning. Ritu turns her laptop round. {table 💻}
Ritu: Our new cluster. Many machines that work as one. {sign 🖥️ Many machines, one cluster}
Ritu: It works. Until it doesn't. {look ritu}
Kavita: And what's wrong then? {look kavita}
Ritu: Nobody can tell me. {shake ritu}
@time 14:00 🛒 A crowd | +3 min 🏃 More copies | +14:17 📦 All ready
- On Tuesday at two, a crowd of shoppers arrives. {hot 1}
- The cluster asks for 18 more copies of the catalogue. Quick! {show 2}
- But each new machine must first load a huge package. {sign 📦 1.21 GB}
- At 14:17, all of them are ready. The crowd is almost gone. {show 3} {cool 1}
@stall
j: Kubernetes runs that cluster. So Kubernetes was too slow!
r: It did what it was told. Nobody had looked at the package.
p: My cousin got an elephant once. Very strong! And nobody had asked about breakfast. {table 🐘🍌}
@place | 📦 Huge package | 🖥️ One group | 🔑 Open password
- The package came from a copied recipe. {no 1}
- All programs shared one group of machines. {no 2}
- A password lay in the shared files. Nobody had decided any of this. {no 3}
- That's a default: it's simply there. {rule If we don't choose, | Kubernetes chooses for us.}
@decide A small new team, one new product | 🧑‍💻
- Now you. Divya's new team is small. Do they need an elephant, too?
A Yes, everybody gets one = Then they feed an elephant to carry one bag. B is better: something simpler.
B* No, something simpler = Good choice! Azure Container Apps runs their programs, with much less work.
C Decide that later = Then the old habit decides for them. B is better: something simpler.
@scene office | Vikram, CTO ; Ritu, platform team lead
- Friday. Three rules stand on the whiteboard. {sign 📝 Three rules}
Vikram: Add a question. Which teams should never touch Kubernetes? {hop vikram}
Ritu: On Monday, I only knew that it breaks. Now I have a list. {look ritu}
@lesson 🐘 | Strong doesn't mean easy. | No choice is a choice, too. | Ask about breakfast first
r: Kubernetes is strong. That doesn't make it easy.
j: And if I choose nothing, a default chooses for me.
p: So before you say thank you, ask what it eats! {hop thing}
- On the page, eleven troubles wait. Start with the one you have today.
`);
