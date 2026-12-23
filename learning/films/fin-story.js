LabFilm.kit("fin-story", `
# fin-story | 🥛 | Two calendars, / one milkman
@title 📅 🥛 📅
- The milkman makes a mark for every litre. So does his customer. Why do both of them count? {hop 2}
@stall
r: ApexWealth is a young company. People keep their money in its app. {sign 📱 A wallet in the app}
r: In month 2, Padmini added up all the wallets. Then she looked at the bank. {sign 14,000 are missing}
j: Somebody took it!
r: Nobody did. Tiny parts of a cent were lost, again and again. {sign Tiny parts, lost every time}
p: Didn't anybody compare? My milkman and I do it every month! {table 📅🥛}
@map a 📱 Wallets > c ⚖️ Compare ; b 🏦 Bank > c
- Our book says one sum. The bank has its own book. {a>c our sum} {b>c bank's sum}
- Each book alone looks fine. Only side by side do you see the hole. {hot c} {no c}
- In month 2 it was already big. On day 1 it was tiny. {sign Compare on day 1!}
@decide When do we compare? | ⚖️
- Now you. How often do you compare your book with the bank's?
A* Every day = Good choice! The mistake is small, and you still know what happened.
B When a customer complains = Nobody complains about a part of a cent. A is better: every day.
C Never, our book is right = Every book believes that. A is better: every day.
@place 1 | ✍️ Write it | +➕ Only add | +⚖️ Compare
- Write every movement down exactly. {hop 1}
- Never change an old line. Add a new one that puts it right. {show 2}
- And every day, compare with somebody else's book. {show 3} {rule Your book is only right | when the other one agrees.}
@compare 📅 Every day | 🗓️ Once a month
- Every day is a bit of work, but the hole stays small. {left A bit of work} {left A small hole}
- Once a month sounds easy. Then you search through thousands of lines. {right Sounds easy} {right A long search}
@lesson 🥛 | Write exactly, only add. | Compare with others every day. | Two calendars, no quarrel
r: Write exactly, and never change an old line.
j: Compare with somebody else's book, every day.
p: My milkman counts very well. Only his milk looks a bit like water! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
