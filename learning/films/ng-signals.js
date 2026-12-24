LabFilm.kit("ng-signals", `
# ng-signals | 🎨 | I painted my shadow. / Then I walked away
@title 🚶 🎨 👤
- He paints his shadow on the street. Then he goes home. The shadow stays there. {hop 1}
@scene warehouse | Pankaj, operations manager
- Early morning at the packing tables. 4,200 orders are waiting. {table 📦🖥️}
Pankaj: Only the late ones, please. Hello? {sign 👆 Click}
Pankaj: I click again. And now it goes on, and off! {sign ✅ ❌ On, and off again} {shake pankaj}
Pankaj: It's fine when I don't touch it. {look pankaj}
@scene office | Rohan, junior developer ; Kavita, architect
Rohan: I only moved the mouse. No order has changed. {table 🖥️}
Kavita: And how often did the tiles count their late orders? {look kavita}
- 69,120 times. In one minute. {num 69,120 | counts, and nobody asked}
@stall
j: Then count once, and write the number down!
p: My son painted his shadow on the street. Then he moved, and it was wrong. {table 🎨👤}
@map a 📦 Orders > b 🧮 Late > c 🔢 On screen ; d 👆 Mouse
- A signal is a value that knows its readers. {hot a}
- An order changes. It only says: you're old now. {a>b old} {b>c old}
- The screen looks, and it's counted once. {ok c} {sign Counted when you look}
- And the mouse? Nobody here reads it. Nothing happens. {cool a} {hot d}
@decide The list changes. The total must follow | 🛒
- Now you. How does the new total get on the screen?
A* Give the rule: add them up = Good choice! It follows by itself, like a real shadow.
B Copy it after each change = One day, somebody forgets. A is better: give the rule.
C Count at every mouse move = That's how the screen froze. A is better: give the rule.
@scene warehouse | Pankaj, operations manager
- The next morning. A click, and it's there. {sign 👆 ✅}
Pankaj: I forgot the dashboard existed. That's a compliment. {hop pankaj}
- But a signal sees only a new list. A change inside the old one stays unseen. {rule Give a rule, | not a copy.}
@lesson 🎨 | A signal knows its readers. | Give a rule, not a copy. | Don't paint the shadow
r: A signal knows who reads it.
j: So I give the rule, and never a copy.
p: There are nine shadows on our street now. And no boy! {hop thing}
- On the page, you draw the map behind Pankaj's screen.
`);
