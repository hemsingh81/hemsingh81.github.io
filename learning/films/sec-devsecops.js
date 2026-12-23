LabFilm.kit("sec-devsecops", `
# sec-devsecops | 🥜 | 31 sweet boxes, / one bad nut
@title 🎁 🥜
- One bad nut is in one of your boxes. Which box is it? {shake 2}
@stall
r: VaultPay builds its app with small parts from other people. {sign 📦 1,412 parts}
r: One Monday, one small part was bad. It took a key from the build computer. {sign 📦 One bad part}
j: So look in our list. Do we use it?
r: It wasn't in our list. It came in with another part. {sign 31 images. Which ones?}
p: On my sweet boxes there's a label. Milk, sugar, nuts. {table 🎁🏷️}
@map a 📦 Parts > b 🏭 Build > c 🏷️ Label > d 🚀 Live
- Think of a kitchen. Parts come in, and the finished app goes out. {a>b parts}
- At the way in, lock the versions. And let no part run its own script. {hot a} {sign Lock what comes in}
- Keep the keys out of the kitchen. Then a bad part finds nothing. {hot b} {sign No keys in the build}
- Then write a label: everything that's inside. It's called an SBOM. {hot c} {sign SBOM: the list of parts}
@compare 😟 Without a label | 🏷️ With a label
- Without it, the search took 30 hours. {left Open every image} {left 30 hours}
- With it, you search one list, and take back only the bad boxes. {right Search one list} {right Take back only those}
@decide A new version came out today | 📦
- Now you. A part you use has a new version, one hour old. What do you do?
A Take it at once = Bad versions are often found in the first days. B is better: wait a little.
B* Wait a few days, then test = Good choice! Others look at it first, and bad ones are often found by then.
C Never take new versions = Then old, known holes stay open. B is better: wait a little, then take it.
@place ⏳ Waiting | 🏷️ Labels | 🧑 An owner
- You wait a little, you keep labels, and somebody must look after it. {hot 3}
- Know what goes in. Label what comes out. {rule Know what goes in. | Label what comes out.}
@lesson 🥜 | Lock what comes in. | No keys in the build. | A label on every box
r: Lock what comes in, and keep the keys away.
j: And put a label on every image.
p: Then I throw away one box, and not all 31! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
