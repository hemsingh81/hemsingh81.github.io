LabFilm.kit("pbi-relationships", `
# pbi-relationships | 🧳 | A ticket for the busiest / month of the year
@title 🧳 📅 👗
- A tailor wants to travel. A page tells him when. {hop 1}
@scene desk | Pankaj, tailor ; Rohan, junior developer ; Kavya, at the counter
Pankaj: I need one week off. When is it quiet? {table 🧳}
Rohan: December has only two wedding dresses! {sign December: 2 dresses}
Pankaj: Then I'll go on Monday! {hop pankaj}
Kavya: Only two? Look at my paper calendar. {look kavya}
- There's a gold star for each wedding. She counts thirteen. {shake rohan} {sign 13 gold stars}
@stall
p: I order milk on Monday, and it comes on Friday. Which day is milk day? {table 🥛📅}
r: Both. You must say which one you mean.
j: So "in December" has two meanings, too!
@map c 📅 Calendar > d 👗 Dresses
- Each dress has two dates: the order, and the wedding.
- Only one line can work by itself. Here, it's the order. {hot c} {c>d ordered}
- The line for the wedding is dotted. It waits until somebody calls it. {rule A solid line works by itself. | A dotted line waits.}
@decide The page needs both dates. What now? | 📅
- Now you. Two questions, two dates, one calendar. What do you do?
A* Call the dotted line = Good choice! One formula uses the wedding day, and all the other charts stay as they are.
B Exchange the two lines = Then the chart for the orders is wrong, without a message. A is better.
C Trust the total = The total is 25 for both dates. It can't warn you. A is better.
@bars Dresses for December | Ordered = 2 = 2 | +Needed = 13 = 13
- Two were ordered in December. {hot 1}
- But thirteen must be ready. {show 2} {hot 2}
- It's the same table, with another date. {sign Same table, other date}
@scene station | Pankaj, tailor
- From the last day of December, nine days are free. {sign 31 December}
Pankaj: New year with my mother! {hop pankaj}
@lesson 🧳 | One date for each question | Which day do you mean? | Ask before you count
r: So ask by which date a chart is counting.
j: And if you filter by both dates at once, take two calendars!
p: Now I write both days on my milk bill. {hop thing}
- On the page, you also find nine dresses that had no month.
`);
