LabFilm.kit("ng-signals", `
# ng-signals | 🎨 | I painted my shadow. / Then I walked away
@title 🚶 🎨 👤
- He paints his shadow on the street. Then he goes home. The shadow stays there. {hop 1}
@stall
r: In a warehouse, Pankaj had a big screen with 300 small parts. Each time he moved the mouse, it froze. {sign 🖱️ 300 parts, one mouse}
j: Because it's so big?
r: No. The program worked everything out again. For nothing! {sign 🔁 Everything again, for nothing}
j: Then I'd write down each total, and change it by hand.
p: My son painted his shadow on the street. Then he moved, and it was wrong! {table 🎨👤}
@map a 📦 Orders > b 🧮 Late ones > c 🔢 Total ; d 🖱️ Mouse
- A signal is a value that knows who reads it. {hot a}
- An order changes. It only says: you're old now. That's quick. {a>b old} {b>c old}
- Somebody looks at the total? Then it's worked out, once. {ok c} {sign Worked out when you look}
- And the mouse? Nobody here reads it. So nothing happens. {hot d} {cool a}
@compare 🎨 Painted by hand | 👤 A real shadow
- You can copy a total into a second value. But then you must always remember it. {left A second copy} {left One day, it's wrong}
- Or you give the rule: count the orders. In Angular, that's called computed. {right Only a rule} {right It follows by itself}
- The shadow follows, and you do nothing. {rule Don't copy a value. | Say how to work it out.}
@decide The screen needs the sum of a list | 🛒
- Now you. The list changes often. How does the sum get on the screen?
A* Give the rule for the sum = Good choice! It's always right, and it's worked out only when needed.
B Copy it after each change = One day, somebody forgets it. A is better: give the rule.
C Work it out with each mouse move = That's how the screen froze. A is better: give the rule.
@place 1 | 📋 Old list | +✨ New list
- The price: a signal sees only a new thing. If you write into the old list, it sees nothing. {no 1}
- So make a new list, with the change in it. {show 2} {ok 2}
@lesson 🎨 | A signal knows its readers. | Give a rule, not a copy. | Don't paint the shadow
r: A signal knows who reads it.
j: Give it a rule, not a copy.
p: On our street there are now nine shadows. And no boy! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
