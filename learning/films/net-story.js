LabFilm.kit("net-story", `
# net-story | 🧂 | Salt in the cake. / Who was it?
@title 🍰 🧂 ❓
- The cake is salty. Do you look for the cook, or for the jar? {hop 2}
@scene office | Vikram, CTO ; Divya, product manager
- It's Arjun's first day. 12:14, and Divya's phone rings. {sign 📞 12:14}
Divya: A big fashion shop. Their parcel page shows nothing! {hop divya}
Vikram: Only one shop?
Divya: Five now. And peak week starts in 14 days. {sign 📞📞📞📞📞 Five shops}
@map a 👥 Shoppers > b 🧑‍🔧 Workers > c 🚚 Carrier
- This morning, one small change went live. The page asks the carrier now. {a>b where?} {b>c when?}
- And each worker stands there until the answer comes. {hot b}
- At lunch, they all stand there. {no b} {num 14 | seconds for one page}
@scene desk | Neha, developer ; Arjun, principal engineer
- Three o'clock. The page is quick again. Neha has written a sorry letter. {look neha}
Neha: It was my change. Should I stay away in peak week? {dark}
Arjun: A colleague said yes to it. 31 tests said yes. What warned you? {dark off}
Neha: Nothing. {sign ⚠️ No warning}
@stall
p: My cake was salty once. Two jars, and no label! {table 🧂🍚}
p: I kept the cook, and wrote "salt" on the jar.
@decide All is calm again. What comes next? | 🩹
- Now you. The old version is back. What do you do now?
A Find who did it = Then people hide their mistakes. B is better: build a check.
B* Build a check = Good choice! It warns the next person in time.
C Nothing, it works = Until peak week comes. B is better: build a check.
@bars Problems in week one | All of them = 14 = 14 | +Hidden until live = 1 = 1
- They count the problems of that week. 14! {hot 1}
- And only one of them could hide until it was live. {show 2} {hot 2}
- A check finds the others earlier. {rule End with a check, | not with a name.}
@scene desk | Neha, developer ; Arjun, principal engineer
Neha: January, and the build says no to a line like mine! {sign 🛑 This line waits!}
Arjun: And who wrote that check?
Neha: I did. {hop neha}
@lesson 🧂 | Don't look for a name. | Build a check that warns in time. | Write "salt" on the jar
r: Don't end with a name.
j: End with a check that warns the next person.
p: Same cook, new cake. And today it's sweet! {hop thing}
- On the page, one graph says that all is fine. Find out why it's wrong.
`);
