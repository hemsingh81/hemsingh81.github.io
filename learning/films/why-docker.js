LabFilm.kit("why-docker", `
# why-docker | 🎩 | The trick works at home. / The rabbit lives there
@title 🎩 🐇
- At home, the magic trick always works. On the stage, the hat is empty. {hide 2} {shake 1}
@scene office | Rohan, developer ; Ritu, platform engineer
- Monday, 9:40. Rohan starts a new service on the test server. {table 💻}
Rohan: It runs so well on my laptop! {sign 💻 ✅}
- Two seconds later, it's dead. {dark}
Rohan: But it works on my machine! {dark off} {sign 🧪 ❌}
Ritu: And what does your machine have that test doesn't? {look ritu}
@place 🧩 .NET version | 🔤 A font | ⚙️ A setting
- They make a list. Another version of .NET, the base of the program. {hot 1}
- A font for the PDF. And a setting from May, long forgotten. {hot 2} {hot 3}
- Three rabbits, and all of them stayed at home. {sign 🐇🐇🐇 Still at home}
@decide How does it get to the test server? | 🧪
- Now you. The shop needs 2 copies in the morning, and 20 in the evening.
A Install all by hand = It works today. But the next server has the same hole. C is better: an image.
B Send a virtual machine = That's a whole computer in a file. It works, but starting takes minutes. C is better: an image.
C* Pack it in an image = Good choice! The app and all it needs, in one package. It starts in seconds.
@map i 📦 Image > l 💻 Laptop ; i > t 🧪 Test ; i > s 🛒 Shop
- One package for all places. Each running copy is a container. {i>l copy} {i>t copy} {i>s copy}
- It borrows the operating system of the machine. So it's light. {ok t} {ok s}
@bars Start of one copy | With all tools = 70 = 70 s | +Only the app = 12 = 12 s
- But Rohan packed the building tools, too. 70 seconds! {hot 1}
- Without them, it's 12. {show 2} {hot 2}
@scene office | Rohan, developer ; Ritu, platform engineer
Ritu: And if we must run the code of strangers?
Rohan: Then a virtual machine. Its wall is stronger. {sign 🧱 The stronger wall}
- It runs in test, too. {rule Pack all it needs, | and nothing more.}
@lesson 🎩 | Pack the app with all it needs. | Light and often: a container. | And don't forget the rabbit!
r: Pack the app together with everything it needs.
j: A container starts in seconds. A virtual machine has the stronger wall.
p: Hat, cloth, stick. And the rabbit! Who has the rabbit? {hop thing}
- On the page, you make a very big image small, step by step.
`);
