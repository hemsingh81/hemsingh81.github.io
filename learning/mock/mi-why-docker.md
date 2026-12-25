---
title: Why put it in a container?
topic: Operations
level: Junior
minutes: 25
interviewer: Anjali
role: Backend developer
read: why-docker, why-container-apps
summary: Images, layers, volumes and registries for a first job. When a container helps, when plain code is enough, and where data must never live.
---

## Intro

Hello, I am Anjali, a backend developer. You don't need to know every Docker command today. I want to see if you understand what happens inside, and why we do it. Take your time.

## Q1 · Our small web app runs well on App Service as plain code. A new colleague wants to put it into a container, "because everybody does". What do you tell them?

seconds: 90

### Points

- Asks which problem the container should solve
- Explains that an image holds app, runtime and libraries together
- With plain code, Azure updates the .NET runtime
- With an image, we must build and update it ourselves
- Says when a container is worth it

### Good answer

I ask what doesn't work today. If the answer is "nothing", I would leave the app as it is.

A container is a package. It holds our app, the .NET runtime and all libraries. So it runs the same way on my laptop, on the test server and in the cloud. This is very useful when the app needs something special, or when many services must run on one platform.

But the package also gives us work. With plain code on App Service, Azure installs the updates for .NET. When we bring our own image, this is our job. If nobody builds a new image for a year, old security holes stay in it. We also need a registry, which is the store for images, and a scan.

For one simple web app, I think plain code is less work. I would change my mind when the app needs a tool that App Service doesn't have.

### Many people say

"Containers are always better, because it runs everywhere." The second part is a real advantage. But this app has to run in only one place, and it does. The answer forgets the new job: somebody must build a fresh image every month.

### Follow-up

Now the app must create PDF files, and it needs a special font and a system library. Do you change your answer?

### Follow-up answer

Yes, this is a good reason. In an image, I install the font and the library, and I can test the PDF on my laptop. It will look the same in the cloud. The app can even stay on App Service, because it can run containers too. From now on, we rebuild the image regularly.

## Q2 · In our Dockerfile, one step copies a large test file, and the last step deletes it. The image is still just as big. And a security check still finds the file inside. How can that be?

seconds: 90

### Points

- Steps that change files make a new layer on top
- A later delete only hides the file, the old layer stays
- Everybody who can pull the image can read the old layer
- Never copies the file, with a dockerignore file or a second stage
- A password that was in a layer must be changed

### Good answer

An image is made of layers, like sheets of paper on top of each other. The step that copies the file makes one layer. The step that deletes it makes another one on top. This new layer only says, "don't show this file". The layer below still has it.

So the size stays the same, and with the right tool, anybody who can pull the image can take the file out again.

The repair is to never bring it into the final image. I write the file name into a file called dockerignore. Then the copy step doesn't see it. Or I use two stages. In the first one, I build and test with everything I need. In the second one, I start with a clean, small image and copy only the finished app.

If the file had a password in it, deleting isn't enough. The password is known, so we must change it.

### Many people say

"Docker has a bug, I delete it with another command." It isn't a bug. All layers together are the image, and old ones don't change. When you know this one idea, you also understand why builds are fast or slow.

### Follow-up

It is not a file but a password that the build needs, to download a private package. It must be there for one step. How do you do that?

### Follow-up answer

Docker has build secrets for this. The password is there only while one step runs, and it is not saved in a layer. I don't use a build argument or an environment variable, because both can be found in the image later. The final image should not know that this password exists.

## Q3 · A small clinic runs PostgreSQL in a container on one server. Yesterday they started a newer image. Today all appointments are gone. What happened, and where should this data live?

seconds: 120

### Points

- The data belonged to the old container, not to a named volume
- A new image means a new container, not a changed one
- A named volume keeps data when the container is replaced
- Chooses a managed database for the clinic
- First looks for the old container, its volume and a backup

### Good answer

I think nobody gave the data its own place. A container has a thin layer where it can write. When we start a newer image, we get a new container, and it starts empty.

First I stop and delete nothing. Maybe the old container is still there. And the official PostgreSQL image makes a volume without a name, if we forget to give one. The new container doesn't use it, but the data may still be in it. If not, I need a backup.

For the future, the small repair is a volume with a name. That is a place on the server, outside the container. Each new container uses the same one.

But for a clinic, I would go one step further and take a managed database, for example Azure Database for PostgreSQL. A volume is only a disk. If the server breaks, the disk may be gone too. The managed service makes backups, installs updates and can switch to a second server.

It costs more every month. For patient appointments, this is right.

### Many people say

"You must never run a database in a container." It is a useful habit for important data, but it doesn't explain anything. The clinic lost data because it lived in the wrong place. With a named volume, a small update would have worked. Only a new main version of PostgreSQL needs an extra step for the data.

### Follow-up

Now it is a test database on each developer's laptop. It is filled with example data each morning. Managed service, volume, or neither?

### Follow-up answer

Neither is fine. A container with no volume is perfect here. Each morning it starts empty, a script fills it, and everybody has the same data. If somebody breaks it, they delete it and start again. A managed database for each laptop would cost money and bring nothing. Losing the data is even an advantage here.

## Q4 · Monday, nine o'clock. Twenty servers start at the same time, but no container comes up. The error says "too many requests" while loading images. Nobody changed the code. What do you do?

seconds: 120

### Points

- The images come from a public registry with a limit
- All servers share one address, so they use one limit
- Signs in for now, so that the shop can start
- Moves images to a private registry near the servers
- Uses fixed versions, so nothing changes by surprise

### Good answer

The error comes from the place where the images are, not from our app. I think we load them from Docker Hub. It allows only a certain number of downloads in some hours, when you have no paid account. Our twenty servers go out with one address. So for Docker Hub, they are one very hungry customer.

Now, at nine o'clock, I need a quick way. I sign in with an account that has a higher limit, or I take the images from a server that still has them.

Then I repair it for ever. We use Azure Container Registry. Our own images are there, and it can also keep a copy of public images like Redis. The servers sign in with a managed identity, so we need no password. It is close, so loading is also faster.

It costs a little each month. But the limit always hits us on the worst day, when many servers start together.

I'd also write exact versions. "Latest" can be another image tomorrow.

### Many people say

"I wait some hours, then it works again." It is true, the limit goes away. But the company is closed until lunch, and next Monday it can happen again. The registry is a part of our production, so it should be ours.

### Follow-up

We have written a small open-source tool and want the whole world to use it. Do we put it into our private registry too?

### Follow-up answer

No, this one goes to Docker Hub or another public place, because people look there. Our private registry is made for the opposite: nobody from outside comes in. I'd let the pipeline publish it, with a clear version, and only after a check that no password is inside. Our own servers still use our private copy.

## Q5 · Our whole system runs with Docker Compose on one strong server. Every container has the setting "restart always". The boss asks, "Then we are safe, or do we need something more?" What do you answer?

seconds: 90

### Points

- Restart helps when one container crashes
- Nobody restarts a server that is broken
- A frozen program still runs, so nothing restarts it
- Recommends a platform with several machines for customers
- Container Apps is enough, it doesn't have to be Kubernetes

### Good answer

We are safe against one kind of problem. If a program crashes, Docker starts it again. That is good.

But two things are still open. First, the server itself. If it breaks, everything is down, and nobody is left who can restart it. Also each update of the server is a break. Second, a program can be frozen. It still runs, but it doesn't answer. For Docker, everything looks fine, because the process is alive.

If customers use the system, I would take a platform that watches several machines. It starts lost copies on another machine, checks if the app really answers, and changes versions without a break.

This doesn't have to be Kubernetes. For a small system, Azure Container Apps does it, and we don't look after a cluster. Our images can stay the same.

I'd keep Compose for the laptops. It is the best way to start the API, the database and Redis together with one command.

### Many people say

"Yes, restart always means that it always runs." The name of the setting is a little dangerous. It only works while Docker and the server are alive. Ask one question, "Who restarts the server?", and the answer falls apart.

### Follow-up

It is only a small tool for twelve colleagues, and it may be down for half a day. Would you still leave Compose?

### Follow-up answer

No, then one server with Compose is honest and cheap. I'd add two things: a backup of the data outside the server, and a short text that says how to set it up again. If the server dies, one of us needs an hour. A platform would cost more work than it saves here.

## Tips

- Draw the layers in your head: image below, thin writing layer on top.
- Ask for each file: is it still there when the container is replaced?
- It is fine to say "I'd keep plain code here". It shows that you think.
