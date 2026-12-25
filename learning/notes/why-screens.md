---
title: The screen album
track: Why This Service?
date: 2026-12-25
summary: 101 real screens of Azure services and 16 drawn AWS forms in one place. Look, cover the names, and test what you remember.
---

An interviewer can hear if you've seen a service or only read about it. Here are the pages where you create and set up the services of this track, so your eyes know them too.

## Learning objectives

After this page, you'll be able to:

- Recognise a service from its settings page
- Name two or three settings that you'd choose first, and say why
- Speak about a service as if you had it open in front of you

## How to train with this page

1. Look at one group, about five minutes. Read the lines under each picture.
2. Press **Test me**. The names and the lines are covered now.
3. For each picture, say aloud: which service is it, what would I set here, and why?
4. Tap the line under the picture to check yourself.
5. Come back tomorrow, and take the next group.

The Azure pictures come from Microsoft's open documentation. Portals change often, so a button can be somewhere else today. The settings and their meaning stay much longer. The AWS forms are drawn for this page, because AWS doesn't share its screens with an open licence.

## Where your code runs

The lines under each picture say what to look at.

<!-- shots:start -->

**App Service.** Form that creates an App Service plan, with tier and zone redundancy.

<img src="shots/app-service-create-plan.webp" width="1069" height="1332" loading="lazy" alt="App Service: Form that creates an App Service plan, with tier and zone redundancy.">

- **Operating System**: Linux or Windows, chosen once for the whole plan.
- **Pricing plan**: sets CPU, memory, price and which features work.
- **Zone redundancy**: copies instances across zones, needs at least two instances.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/configure-zone-redundancy/app-service-create-zr-plan.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** List of App Service plan sizes with CPU, memory and instance limits.

<img src="shots/app-service-plan-sizes.webp" width="1138" height="763" loading="lazy" alt="App Service: List of App Service plan sizes with CPU, memory and instance limits.">

- **Premium v3 P1mv3**: memory heavy size, 2 vCPU with 16 GB.
- **Scale (instances)**: highest instance count each size allows.
- **Legacy**: Standard sizes are old, pick Premium v3 for new apps.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/manage-scale-up/explore-pricing-plans.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** Scale out page with automatic scaling and its limits.

<img src="shots/app-service-autoscale.webp" width="1400" height="1056" loading="lazy" alt="App Service: Scale out page with automatic scaling and its limits.">

- **Automatic**: platform adds instances when HTTP traffic grows.
- **Always ready instances**: kept warm, so first requests are not slow.
- **Maximum scale limit**: caps cost and protects the database behind.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/manage-automatic-scaling/azure-portal-always-ready-instances.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**App Service.** Deployment slots page sending part of the traffic to staging.

<img src="shots/app-service-slot-traffic.webp" width="1049" height="411" loading="lazy" alt="App Service: Deployment slots page sending part of the traffic to staging.">

- **Traffic %**: share of users who go to each slot, for canary.
- **PRODUCTION**: the live slot that users reach by default.
- **Swap**: exchanges staging and production without stopping the app.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/web-sites-staged-publishing/route-traffic-to-slot.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** Swap panel that moves the staging slot into production.

<img src="shots/app-service-slot-swap.webp" width="586" height="742" loading="lazy" alt="App Service: Swap panel that moves the staging slot into production.">

- **Source**: the slot with the new version.
- **Target**: the production slot that receives the new version.
- **Old Value**: shows settings that change, check before you swap.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/web-sites-staged-publishing/swap-configure-source-target-slots.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** Networking page of a web app with inbound and outbound settings.

<img src="shots/app-service-networking.webp" width="1258" height="881" loading="lazy" alt="App Service: Networking page of a web app with inbound and outbound settings.">

- **Public network access**: Disabled means the internet cannot call the app.
- **Private endpoints**: private IP for inbound calls from your network.
- **Virtual network integration**: lets outbound calls reach private resources.
- **Hybrid connections**: reaches one on-premises host without a VPN.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/configure-vnet-integration-enable/integration-not-configured.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**App Service.** Health check settings of a web app.

<img src="shots/app-service-health-check.webp" width="1057" height="694" loading="lazy" alt="App Service: Health check settings of a web app.">

- **Path**: URL the platform calls to see if an instance works.
- **Load balancing threshold**: minutes before a failing instance is removed.
- **Health check**: unhealthy instances stop getting traffic and are replaced.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/app-service-monitor-instances-health-check/azure-portal-navigation-health-check.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Azure Functions.** Create Function App form with the hosting plan choices.

<img src="shots/functions-create-hosting-plan.webp" width="1400" height="1211" loading="lazy" alt="Azure Functions: Create Function App form with the hosting plan choices.">

- **Functions Premium**: warm instances and private networking, for steady load.
- **App service plan**: runs functions on dedicated servers you already pay.
- **Container Image**: deploy your own container instead of code.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-how-to-custom-container/function-app-create-container-functions-premium.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure Functions.** Integration view showing trigger, inputs, function and outputs.

<img src="shots/functions-bindings.webp" width="1400" height="635" loading="lazy" alt="Azure Functions: Integration view showing trigger, inputs, function and outputs.">

- **Trigger**: the one event that starts the function.
- **Inputs**: data read for you, here from Azure Cosmos DB.
- **Outputs**: where the result is written without extra client code.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-integrate-storage-queue-output-binding/function-create-output-binding.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure Functions.** Scale out settings of a Functions Premium plan.

<img src="shots/functions-premium-scale.webp" width="855" height="398" loading="lazy" alt="Azure Functions: Scale out settings of a Functions Premium plan.">

- **Maximum Burst**: highest number of instances the plan can reach.
- **Always Ready Instances**: warm instances that avoid cold start for one app.
- **Enforce Scale Out Limit**: stops one app from scaling too far.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-premium-plan/scale-out.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure Functions.** Application settings of a function app.

<img src="shots/functions-app-settings.webp" width="1400" height="695" loading="lazy" alt="Azure Functions: Application settings of a function app.">

- **AzureWebJobsStorage**: storage account the Functions runtime needs.
- **FUNCTIONS_WORKER_RUNTIME**: language the app runs, such as dotnet.
- **Deployment slot setting**: value stays with its slot during a swap.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-how-to-use-azure-function-app-settings/azure-function-app-settings-tab.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure Functions.** Monitor tab with recent runs of one function.

<img src="shots/functions-monitor.webp" width="964" height="423" loading="lazy" alt="Azure Functions: Monitor tab with recent runs of one function.">

- **SUCCESS**: shows at once which runs failed.
- **DURATION (MS)**: slow runs cost more and can time out.
- **Run in Application Insights**: open the query to dig into failures.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-monitoring/monitor-tab-ai-invocations.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Logic Apps.** Create Logic App form with the workflow type.

<img src="shots/logicapps-create.webp" width="800" height="825" loading="lazy" alt="Logic Apps: Create Logic App form with the workflow type.">

- **Workflow Type**: Stateful keeps run history and survives restarts.
- **Enable log analytics**: sends run data for queries and alerts.
- **Region**: the place where the workflow runs.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/logic-apps/media/quickstart-create-example-consumption-workflow/create-logic-app-settings.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Logic Apps.** Logic Apps designer choosing the next action.

<img src="shots/logicapps-designer.webp" width="1120" height="821" loading="lazy" alt="Logic Apps: Logic Apps designer choosing the next action.">

- **Recurrence**: trigger that starts the workflow on a schedule.
- **Built-in**: runs inside Logic Apps, faster and often cheaper.
- **Service Bus**: ready connector, no client code to write.
- **Run history**: see each step of past runs.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/logic-apps/media/add-trigger-action-workflow/designer-overview-actions-standard.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Logic Apps.** Workflow with a schedule, actions and a condition.

<img src="shots/logicapps-workflow.webp" width="542" height="730" loading="lazy" alt="Logic Apps: Workflow with a schedule, actions and a condition.">

- **If travel time exceeds limit**: condition that splits the flow.
- **True**: branch that runs when the condition holds.
- **Create variable to store travel time**: keeps a value for later steps.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/logic-apps/media/tutorial-build-scheduled-recurring-logic-app-workflow/check-travel-time-finished.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AWS Lambda.** These pages make a function that runs code only when called.

<img src="shots/aws-lambda-create.svg" width="760" height="746" loading="lazy" alt="AWS Lambda: These pages make a function that runs code only when called.">

- **Memory**: more memory gives more CPU and can run faster.
- **Timeout**: the function stops when this time is over.
- **Reserve concurrency**: guarantees capacity and also sets an upper limit.
- **Architecture**: the processor type that runs the code.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/lambda/latest/dg/getting-started.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Container Apps.** Basics tab of the Create Container app form.

<img src="shots/container-apps-create.webp" width="944" height="745" loading="lazy" alt="Container Apps: Basics tab of the Create Container app form.">

- **Container Apps environment**: shared secure boundary for apps that talk together.
- **Region**: where the app and its environment run.
- **Optimize for Azure Functions**: adds Functions triggers and autoscaling to the app.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/functions-overview/functions-create-container-app.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Container Apps.** Ingress settings of a container app.

<img src="shots/container-apps-ingress.webp" width="1116" height="723" loading="lazy" alt="Container Apps: Ingress settings of a container app.">

- **Ingress traffic**: decides if only the environment or anyone can call.
- **Target port**: port your container listens on.
- **Session affinity**: keeps one user on the same replica.
- **Insecure connections**: off means HTTP is not allowed.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/ingress/screenshot-ingress-session-affinity.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Container Apps.** Revision management with traffic split between two revisions.

<img src="shots/container-apps-revisions-traffic.webp" width="868" height="320" loading="lazy" alt="Container Apps: Revision management with traffic split between two revisions.">

- **Revision Mode**: Multiple keeps old and new versions running together.
- **Traffic**: percent of requests per revision, for canary releases.
- **Active**: an inactive revision runs no replicas.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/ingress/screenshot-traffic-splitting.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Container Apps.** Chart of requests for each replica of a container app.

<img src="shots/container-apps-replica-metrics.webp" width="1192" height="696" loading="lazy" alt="Container Apps: Chart of requests for each replica of a container app.">

- **Split by**: Replica shows how load spreads after scale out.
- **Requests**: the signal HTTP scale rules react to.
- **New alert rule**: get told when load passes a limit.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/scale-app/azure-container-apps-scale-replicas-metrics-3.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Container Apps.** Networking tab when creating a Container Apps environment.

<img src="shots/container-apps-environment-network.webp" width="755" height="669" loading="lazy" alt="Container Apps: Networking tab when creating a Container Apps environment.">

- **Infrastructure subnet**: subnet in your network where the environment runs.
- **Internal**: endpoint is private, reached only from the network.
- **External**: apps get a public IP address.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/screen-shot-vnet-configuration.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Amazon ECS.** This form keeps a chosen number of containers running.

<img src="shots/aws-ecs-service.svg" width="760" height="1026" loading="lazy" alt="Amazon ECS: This form keeps a chosen number of containers running.">

- **Desired tasks**: the number of copies ECS keeps running.
- **Launch type**: Fargate means AWS manages the servers.
- **Use the Amazon ECS deployment circuit breaker**: stops bad releases.
- **Maximum number of tasks**: the limit for automatic scaling.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonECS/latest/developerguide/create-service-console-v2.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Container Registry.** Create container registry form with the SKU choice.

<img src="shots/acr-create.webp" width="1156" height="984" loading="lazy" alt="Container Registry: Create container registry form with the SKU choice.">

- **SKU**: Premium is needed for geo-replication and private endpoints.
- **Registry name**: becomes the login server ending in azurecr.io.
- **Networking**: tab where public access is limited.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/35d041da01bcd2bf1210adb0046f411ec20abeb3/articles/container-registry/media/container-registry-get-started-portal/qs-portal-03.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Container Registry.** Panel that adds a replica of the registry in another region.

<img src="shots/acr-geo-replication.webp" width="1140" height="538" loading="lazy" alt="Container Registry: Panel that adds a replica of the registry in another region.">

- **Replications**: copies images close to clusters in other regions.
- **Location**: region that gets its own replica.
- **Availability zones**: replica survives the loss of one zone.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/35d041da01bcd2bf1210adb0046f411ec20abeb3/articles/container-registry/media/zone-redundancy/enable-availability-zones-replication-portal.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**AKS.** Basics tab of the Create Kubernetes cluster form.

<img src="shots/aks-create-basics.webp" width="868" height="1282" loading="lazy" alt="AKS: Basics tab of the Create Kubernetes cluster form.">

- **AKS pricing tier**: Free has no uptime SLA for the control plane.
- **Automatic upgrade**: keeps the cluster on patched versions.
- **Availability zones**: spread nodes so one zone failure is survived.
- **Authentication and Authorization**: who can use the cluster, Entra or local.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/learn/media/quick-kubernetes-deploy-portal/create-cluster-basics.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AKS.** Form that adds a node pool to a cluster.

<img src="shots/aks-node-pool.webp" width="837" height="1272" loading="lazy" alt="AKS: Form that adds a node pool to a cluster.">

- **Mode**: System pools run core pods, User pools run yours.
- **Scale method**: Autoscale adds nodes when pods cannot be placed.
- **Max pods per node**: limits pods and uses subnet addresses.
- **Enable Azure Spot instances**: cheap nodes that can be taken back.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/learn/media/quick-kubernetes-deploy-portal/create-node-pool-linux.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AKS.** Networking tab of the Create Kubernetes cluster form.

<img src="shots/aks-networking.webp" width="1142" height="1361" loading="lazy" alt="AKS: Networking tab of the Create Kubernetes cluster form.">

- **Enable private cluster**: API server gets no public address.
- **Azure CNI**: every pod gets its own network IP address.
- **kubenet**: saves IP addresses, pods use a separate range.
- **Network policy**: controls which pods may talk to each other.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/media/configure-azure-cni/aks-create-networking-tab.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**AKS.** Node pools page of a running cluster with autoscaler events.

<img src="shots/aks-node-pools-view.webp" width="1400" height="369" loading="lazy" alt="AKS: Node pools page of a running cluster with autoscaler events.">

- **Scale method**: shows which pools use Autoscale.
- **Target nodes**: how many nodes the autoscaler wants.
- **Scale-up not triggered**: pods waiting that no new node could help.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/media/cluster-autoscaler/main-blade-tiles.png">source</a>, 2023, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## APIs, messages and events

The lines under each picture say what to look at.

<!-- shots:start -->

**API Management.** Create API Management service form with the pricing tier.

<img src="shots/apim-create.webp" width="739" height="679" loading="lazy" alt="API Management: Create API Management service form with the pricing tier.">

- **Pricing tier**: decides SLA, scale units and virtual network support.
- **Organization name**: shown to developers in the developer portal.
- **Managed identity**: lets the gateway call Azure services without secrets.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/get-started-create-service-instance/create-api-management-instance-1.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**API Management.** Design view of an API with inbound, outbound and backend parts.

<img src="shots/apim-api-design.webp" width="1201" height="570" loading="lazy" alt="API Management: Design view of an API with inbound, outbound and backend parts.">

- **Inbound processing**: policies that run before the backend is called.
- **Outbound processing**: policies that change the response to the client.
- **All operations**: a policy here applies to every operation.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/set-edit-policies/code-editor.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**API Management.** Policy code editor adding a rate limit rule.

<img src="shots/apim-rate-limit-policy.webp" width="761" height="495" loading="lazy" alt="API Management: Policy code editor adding a rate limit rule.">

- **rate-limit-by-key**: limits calls for each key, such as each user.
- **Limit call rate per key**: one limit for each key you pick.
- **Validate JWT**: reject requests without a valid token.
- **<base />**: keeps the policies of the wider scope.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/transform-api/limit-call-rate-per-key.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**API Management.** Products page of an API Management service.

<img src="shots/apim-products.webp" width="1400" height="646" loading="lazy" alt="API Management: Products page of an API Management service.">

- **Products**: groups of APIs that developers subscribe to.
- **Access control**: which groups can see and use the product.
- **State**: only a Published product is visible to developers.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/api-management-howto-add-products/add-product-portal.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**API Management.** New subscription panel with its scope and keys.

<img src="shots/apim-subscription.webp" width="1071" height="738" loading="lazy" alt="API Management: New subscription panel with its scope and keys.">

- **Scope**: key works for all APIs, one API or product.
- **Primary key**: two keys let you rotate without downtime.
- **Allow tracing**: debugging help, keep it off in production.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/api-management-howto-create-subscriptions/create-subscription.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**API Management.** Autoscale rules of an API Management service.

<img src="shots/apim-autoscale.webp" width="1400" height="410" loading="lazy" alt="API Management: Autoscale rules of an API Management service.">

- **(Average) Capacity > 80**: add a unit when the gateway is busy.
- **Minimum**: units that always run, even when quiet.
- **Maximum**: the most units, so cost is capped.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/api-management-howto-autoscale/07.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Service Bus.** Create namespace form of Service Bus.

<img src="shots/servicebus-create-namespace.webp" width="1153" height="740" loading="lazy" alt="Service Bus: Create namespace form of Service Bus.">

- **Pricing tier**: topics need Standard, private network needs Premium.
- **Namespace name**: the address clients connect to.
- **Location**: a region with zones gives zone redundancy.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/includes/media/service-bus-create-namespace-portal/create-namespace.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Service Bus.** Create queue panel with delivery and lock settings.

<img src="shots/servicebus-create-queue.webp" width="1115" height="1040" loading="lazy" alt="Service Bus: Create queue panel with delivery and lock settings.">

- **Max delivery count**: after this many tries the message is dead-lettered.
- **Lock duration**: time one receiver has to finish a message.
- **Enable sessions**: keeps order for messages with the same session id.
- **Message time to live**: old messages expire after this time.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/includes/media/service-bus-create-queue-portal/create-queue.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Service Bus.** Create queue panel with duplicate detection turned on.

<img src="shots/servicebus-duplicate-detection.webp" width="435" height="893" loading="lazy" alt="Service Bus: Create queue panel with duplicate detection turned on.">

- **Enable duplicate detection**: drops a second message with the same id.
- **Duplicate detection window**: how long message ids are remembered.
- **Enable partitioning**: spreads the queue to raise throughput.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/media/enable-duplicate-detection/create-queue.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Service Bus.** Overview of a topic subscription with settings, counts and filters.

<img src="shots/servicebus-subscription-filter.webp" width="1217" height="752" loading="lazy" alt="Service Bus: Overview of a topic subscription with settings, counts and filters.">

- **Add filter**: subscription receives only the messages that match.
- **Dead-letter**: count of messages that could not be processed.
- **Message lock duration**: time to finish before another receiver gets it.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/media/service-bus-filter-examples/filters-section.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Service Bus.** Service Bus Explorer peeking messages in a queue.

<img src="shots/servicebus-explorer-peek.webp" width="1400" height="926" loading="lazy" alt="Service Bus: Service Bus Explorer peeking messages in a queue.">

- **Peek Mode**: reads messages without removing or locking them.
- **Dead-letter (0)**: tab where failed messages are inspected.
- **Delivery Count**: how many times a message was received.
- **Re-send selected messages**: send chosen messages again after a fix.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/media/service-bus-explorer/peek-message-from-queue.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Amazon SQS.** This form makes a queue that holds messages until a worker takes them.

<img src="shots/aws-sqs-create.svg" width="760" height="956" loading="lazy" alt="Amazon SQS: This form makes a queue that holds messages until a worker takes them.">

- **Visibility timeout**: hides a message while one worker handles it.
- **Dead-letter queue**: keeps failed messages for later checking.
- **Maximum receives**: tries allowed before a message moves away.
- **Receive message wait time**: long polling means fewer empty calls.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/creating-sqs-standard-queues.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon SNS.** These forms make a topic that sends one message to many subscribers.

<img src="shots/aws-sns-topic-subscription.svg" width="760" height="942" loading="lazy" alt="Amazon SNS: These forms make a topic that sends one message to many subscribers.">

- **Protocol**: where each copy goes, such as SQS or Lambda.
- **Subscription filter policy**: a subscriber gets only the messages it needs.
- **Redrive policy (dead-letter queue)**: keeps messages that could not be delivered.
- **Type**: FIFO keeps order and cannot change later.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/sns/latest/dg/sns-create-topic.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Event Grid.** Basics tab of a new event subscription.

<img src="shots/eventgrid-create-subscription.webp" width="1400" height="1417" loading="lazy" alt="Event Grid: Basics tab of a new event subscription.">

- **Filter to Event Types**: deliver only the events you need.
- **Endpoint Type**: the handler, here a Web Hook.
- **Managed identity type**: deliver events without stored keys.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/blob-event-quickstart-portal/create-subscription.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Event Grid.** Filters tab with subject filtering on an event subscription.

<img src="shots/eventgrid-subject-filter.webp" width="900" height="640" loading="lazy" alt="Event Grid: Filters tab with subject filtering on an event subscription.">

- **Subject Begins With**: only events from this container or path.
- **Subject Ends With**: only files with this ending.
- **Event Schema**: format of the events that are sent.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/how-to-filter-events/subject-filter-example.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Event Grid.** Retry policy settings of an event subscription.

<img src="shots/eventgrid-retry.webp" width="1400" height="1520" loading="lazy" alt="Event Grid: Retry policy settings of an event subscription.">

- **Max Event Delivery Attempts**: stops retrying after this many tries.
- **Event Time to Live**: stops retrying when the event is too old.
- **Enable dead-lettering**: without it, failed events are lost.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/manage-event-delivery/retry-policy-settings.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Event Grid.** Dead-letter settings of an event subscription.

<img src="shots/eventgrid-dead-letter.webp" width="1400" height="1497" loading="lazy" alt="Event Grid: Dead-letter settings of an event subscription.">

- **Enable dead-lettering**: keeps events that could not be delivered.
- **Storage Blob Container**: where the undelivered events are saved.
- **MANAGED IDENTITY FOR DEAD-LETTER**: write to storage without a key.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-grid/media/manage-event-delivery/dead-letter-configuration.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Event Hubs.** Basics tab of the Create Event Hub form.

<img src="shots/eventhubs-create-hub.webp" width="754" height="550" loading="lazy" alt="Event Hubs: Basics tab of the Create Event Hub form.">

- **Partition count**: sets how many consumers can read in parallel.
- **Cleanup policy**: Delete removes old events after the retention time.
- **Retention time (hrs)**: how long events can be read again.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-hubs/media/event-hubs-quickstart-portal/create-event-hub-basics-settings.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Event Hubs.** Capture tab that saves the event stream to storage.

<img src="shots/eventhubs-capture.webp" width="758" height="838" loading="lazy" alt="Event Hubs: Capture tab that saves the event stream to storage.">

- **Capture**: writes events to storage automatically.
- **Time window (minutes)**: a file is written at least this often.
- **Size window (MB)**: a file is written when it reaches this size.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-hubs/media/event-hubs-capture-enable-through-portal/capture-basic-settings.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Event Hubs.** Scale page of an Event Hubs namespace.

<img src="shots/eventhubs-throughput.webp" width="982" height="493" loading="lazy" alt="Event Hubs: Scale page of an Event Hubs namespace.">

- **THROUGHPUT UNITS**: capacity you pay for, shared by all hubs.
- **AUTO-INFLATE**: raises throughput units by itself when traffic grows.
- **Networking**: limit access to your own network.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/event-hubs/media/event-hubs-auto-inflate/scale-settings.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Amazon EventBridge.** This form sends matching events from an event bus to a target.

<img src="shots/aws-eventbridge-rule.svg" width="760" height="1018" loading="lazy" alt="Amazon EventBridge: This form sends matching events from an event bus to a target.">

- **Event pattern**: only matching events reach the target.
- **Retry attempts**: how many times delivery is tried again.
- **Dead-letter queue**: events that fail delivery are not lost.
- **Execution role**: gives the rule permission to call the target.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-rule-wizard.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Where data lives

The lines under each picture say what to look at.

<!-- shots:start -->

**Storage account.** Basics tab of the Create a storage account form.

<img src="shots/storage-create.webp" width="734" height="615" loading="lazy" alt="Storage account: Basics tab of the Create a storage account form.">

- **Performance**: Premium gives low latency, Standard suits most cases.
- **Redundancy**: how many copies and where, LRS is one datacenter.
- **Networking**: tab to block public access.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/solution-integration/validated-partners/data-management/media/komprise-quick-start-guide-v2/screenshot-create-storage-account.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Storage account.** Redundancy page with the replication choices.

<img src="shots/storage-redundancy.webp" width="800" height="391" loading="lazy" alt="Storage account: Redundancy page with the replication choices.">

- **Locally-redundant storage (LRS)**: three copies in one datacenter.
- **Geo-redundant storage (GRS)**: also copies to a second region.
- **Read-access geo-redundant storage (RA-GRS)**: second region can be read.
- **Zone-redundant storage (ZRS)**: copies across zones in one region.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/common/media/redundancy-migration/change-replication-option.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Storage account.** Lifecycle rule that moves old blobs to archive.

<img src="shots/storage-lifecycle-rule.webp" width="1263" height="1254" loading="lazy" alt="Storage account: Lifecycle rule that moves old blobs to archive.">

- **More than (days ago)**: age at which the rule acts.
- **Move to archive storage**: cheapest to keep, slow and costly to read.
- **Last accessed**: choose by use instead of by change date.
- **Skip blobs that have been rehydrated in the last**: avoids moving back at once.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/blobs/media/archive-blob/lifecycle-policy-base-blobs-tab-portal.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Storage account.** Generate SAS panel for a container.

<img src="shots/storage-sas.webp" width="423" height="625" loading="lazy" alt="Storage account: Generate SAS panel for a container.">

- **Signing method**: user delegation key is safer than account key.
- **Permissions**: give only what the caller needs.
- **Expiry**: a short life limits damage if it leaks.
- **Allowed protocols**: HTTPS only stops plain traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/blobs/media/blob-containers-portal/generate-container-sas-lrg.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Storage account.** Network access rules of a storage account.

<img src="shots/storage-network-rules.webp" width="984" height="848" loading="lazy" alt="Storage account: Network access rules of a storage account.">

- **Add a virtual network**: only chosen subnets can reach the account.
- **IPv4 Addresses**: lets only chosen public addresses in.
- **Allow trusted Microsoft services to access this resource**: lets Azure services pass the firewall.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/files/media/storage-files-networking-endpoints/restrict-public-endpoint.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Amazon S3.** This form makes a container that stores files as objects.

<img src="shots/aws-s3-bucket-create.svg" width="760" height="956" loading="lazy" alt="Amazon S3: This form makes a container that stores files as objects.">

- **Block Public Access settings for this bucket**: stops accidental public files.
- **Bucket Versioning**: old copies help after wrong delete or overwrite.
- **Encryption type**: SSE-KMS lets you control the key.
- **Object Lock**: files cannot be deleted for a set time.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/create-bucket-overview.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon S3.** This form moves old files to cheaper storage and deletes them later.

<img src="shots/aws-s3-lifecycle.svg" width="760" height="854" loading="lazy" alt="Amazon S3: This form moves old files to cheaper storage and deletes them later.">

- **Storage class transitions**: old data moves to cheaper storage.
- **Days after objects become noncurrent**: old versions do not pile up.
- **Delete incomplete multipart uploads**: removes half uploaded file parts.
- **Prefix**: the rule touches only one group of files.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/how-to-set-lifecycle-configuration-intro.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Cosmos DB.** Basics tab of the Create Azure Cosmos DB Account form.

<img src="shots/cosmos-create.webp" width="1400" height="782" loading="lazy" alt="Cosmos DB: Basics tab of the Create Azure Cosmos DB Account form.">

- **Capacity mode**: Serverless suits rare traffic, Provisioned suits steady load.
- **Global Distribution**: tab where extra regions are added.
- **Backup Policy**: tab that sets how data can be restored.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/create-account-portal/new-cosmos-account-page.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Cosmos DB.** New Container panel with partition key and manual throughput.

<img src="shots/cosmos-partition-key.webp" width="1200" height="1142" loading="lazy" alt="Cosmos DB: New Container panel with partition key and manual throughput.">

- **Partition key**: spreads data, a bad key gives hot partitions.
- **Container throughput (400 - unlimited RU/s)**: capacity reserved for this container.
- **Share throughput across containers**: containers in the database share RUs.
- **Unique keys**: stops two items with the same value.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/media/how-to-provision-container-throughput/provision-container-throughput-portal-sql-api.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Cosmos DB.** Default consistency page with the five levels.

<img src="shots/cosmos-consistency.webp" width="1206" height="527" loading="lazy" alt="Cosmos DB: Default consistency page with the five levels.">

- **STRONG**: always the newest data, higher latency.
- **SESSION**: a user reads their own writes, the usual choice.
- **EVENTUAL**: fastest and cheapest, data may be old.
- **BOUNDED STALENESS**: reads lag by at most a set amount.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/how-to-manage-consistency/consistency-settings.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Cosmos DB.** New Container panel with autoscale throughput on the database.

<img src="shots/cosmos-autoscale.webp" width="1200" height="1155" loading="lazy" alt="Cosmos DB: New Container panel with autoscale throughput on the database.">

- **Autoscale**: RUs follow traffic instead of a fixed number.
- **Database Max RU/s**: ceiling, it scales down to 10 percent.
- **Partition key**: choose it now, it cannot be edited later.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/how-to-provision-autoscale-throughput/create-new-autoscale-container.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Cosmos DB.** Replicate data globally page with write and read regions.

<img src="shots/cosmos-global-regions.webp" width="1400" height="359" loading="lazy" alt="Cosmos DB: Replicate data globally page with write and read regions.">

- **Multi-region writes**: users can write in the nearest region.
- **Availability Zone**: copies inside one region survive a zone loss.
- **Service-Managed Failover**: Azure moves writes if the region fails.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/media/how-to-manage-database-account/replicate-data-globally.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Cosmos DB.** Insights chart showing one hot partition.

<img src="shots/cosmos-hot-partition.webp" width="1400" height="379" loading="lazy" alt="Cosmos DB: Insights chart showing one hot partition.">

- **Normalized RU Consumption (%) By PartitionKeyRangeID**: shows uneven load between partitions.
- **Insights (preview)**: ready charts for throughput and latency.
- **Alerts**: get told before requests are throttled.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/troubleshoot-request-rate-too-large/split-norm-utilization-by-pkrange-hot-partition.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Amazon DynamoDB.** This form makes a key-value table that grows without servers to manage.

<img src="shots/aws-dynamodb-create.svg" width="760" height="874" loading="lazy" alt="Amazon DynamoDB: This form makes a key-value table that grows without servers to manage.">

- **Partition key**: spreads data, so choose many different values.
- **Sort key**: orders items inside one partition for range queries.
- **Read/write capacity settings**: on-demand for unknown load, provisioned for steady.
- **Deletion protection**: stops an accidental table delete.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/rbac-create-table.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Azure SQL.** Basics tab of the Create SQL Database form.

<img src="shots/sql-create.webp" width="746" height="788" loading="lazy" alt="Azure SQL: Basics tab of the Create SQL Database form.">

- **Server**: logical server that holds databases, logins and firewall.
- **Want to use SQL elastic pool?**: databases share capacity to save money.
- **Compute + storage**: choose tier, vCores and size.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/includes/media/sql-database-create-single-database/new-sql-database-basics.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Azure SQL.** Configure page with service tier and compute tier.

<img src="shots/sql-compute-tier.webp" width="1400" height="993" loading="lazy" alt="Azure SQL: Configure page with service tier and compute tier.">

- **General Purpose**: normal workloads at lower cost.
- **Business Critical**: lowest latency and higher resilience.
- **Hyperscale**: very large databases with scalable storage.
- **Serverless**: compute scales by itself and bills per second.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/database/media/service-tiers-vcore/configure-sql-database.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure SQL.** Failover group with primary and secondary servers.

<img src="shots/sql-failover-group.webp" width="830" height="632" loading="lazy" alt="Azure SQL: Failover group with primary and secondary servers.">

- **READ/WRITE FAILOVER POLICY**: Automatic fails over without a person.
- **Secondary**: copy in another region ready to take over.
- **Failover**: planned switch without data loss.
- **Forced Failover**: switch when primary is gone, may lose data.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/database/media/failover-group-add-single-database-tutorial/failover-sql-db.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Amazon RDS.** This form makes a managed relational database server.

<img src="shots/aws-rds-create.svg" width="760" height="990" loading="lazy" alt="Amazon RDS: This form makes a managed relational database server.">

- **Multi-AZ deployment**: a standby in another zone takes over.
- **Public access**: choose No so the internet cannot connect.
- **Backup retention period**: how many days you can go back.
- **Enable Encryption**: stored data is protected with a key.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_CreateDBInstance.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Azure Cache for Redis, the older service.** Basics tab of the New Redis Cache form.

<img src="shots/redis-create.webp" width="654" height="717" loading="lazy" alt="Azure Cache for Redis, the older service: Basics tab of the New Redis Cache form.">

- **Cache SKU**: tier decides performance, features and price.
- **Cache size**: memory available for your keys.
- **DNS name**: host name the application connects to.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/includes/media/managed-redis-create/managed-redis-new-cache-basics.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure Cache for Redis, the older service.** Scale page with cache tiers, sizes and prices.

<img src="shots/redis-scale.webp" width="1159" height="494" loading="lazy" alt="Azure Cache for Redis, the older service: Scale page with cache tiers, sizes and prices.">

- **Premium**: adds persistence, clustering and virtual network.
- **Standard**: two nodes with replication and an SLA.
- **Redis Cluster**: splits data over shards to grow further.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/media/cache-how-to-scale/select-a-tier.png">source</a>, 2021, made smaller, price removed. The portal changes over time.</p>

**Azure Cache for Redis, the older service.** Networking tab of the New Redis Cache form.

<img src="shots/redis-private-endpoint.webp" width="1400" height="709" loading="lazy" alt="Azure Cache for Redis, the older service: Networking tab of the New Redis Cache form.">

- **Connectivity method**: public endpoint or private endpoint.
- **Private Endpoint**: the cache gets a private IP in your network.
- **Private DNS Zone**: makes the host name resolve to that IP.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/media/cache-private-link/3-add-private-endpoint.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure Cache for Redis, the older service.** Overview of a cache with memory and server load charts.

<img src="shots/redis-metrics.webp" width="953" height="888" loading="lazy" alt="Azure Cache for Redis, the older service: Overview of a cache with memory and server load charts.">

- **Used Memory (Max)**: near the limit means keys get removed.
- **Server Load (Max)**: high load makes all commands slow.
- **Data persistence**: keeps data after a restart.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/media/cache-insights-overview/cache-overview-metrics.png">source</a>, 2025, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## The way in and the private network

The lines under each picture say what to look at.

<!-- shots:start -->

**Front Door.** Create a Front Door profile form.

<img src="shots/frontdoor-create.webp" width="716" height="966" loading="lazy" alt="Front Door: Create a Front Door profile form.">

- **Tier**: Premium adds managed WAF rules and Private Link.
- **Origin host name**: the backend that serves the requests.
- **WAF policy**: blocks attacks at the edge.
- **Enable caching**: answers from the edge, less load behind.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/create-front-door-portal/front-door-quick-create-2.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Front Door.** Add a route and origin group panels side by side.

<img src="shots/frontdoor-route-origin-group.webp" width="800" height="629" loading="lazy" alt="Front Door: Add a route and origin group panels side by side.">

- **Patterns to match**: URL paths that use this route.
- **Priority**: lower number is used first, for failover.
- **Weight**: share of traffic between origins of equal priority.
- **Enable health probes**: stops sending traffic to a failed origin.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/create-front-door-portal/add-route-page.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Front Door.** Add an origin panel.

<img src="shots/frontdoor-origin.webp" width="625" height="815" loading="lazy" alt="Front Door: Add an origin panel.">

- **Origin host header**: host name the backend sees.
- **Priority**: backup origins get a higher number.
- **Enable private link service**: reach the origin without a public address.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/how-to-configure-origin/add-origin.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Front Door.** Route settings with caching turned on.

<img src="shots/frontdoor-caching.webp" width="600" height="803" loading="lazy" alt="Front Door: Route settings with caching turned on.">

- **Enable caching**: keeps copies at the edge.
- **Query string caching behavior**: decides if the query changes the cache key.
- **Redirect all traffic to use HTTPS**: no plain HTTP reaches the app.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/how-to-configure-caching/update-route.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Application Gateway.** Basics tab of the Create application gateway form.

<img src="shots/appgw-create.webp" width="1142" height="1426" loading="lazy" alt="Application Gateway: Basics tab of the Create application gateway form.">

- **Tier**: Standard V2, or choose the WAF tier for protection.
- **Enable autoscaling**: number of instances follows the traffic.
- **Availability zone**: spread over zones for resilience.
- **Virtual network**: the gateway needs its own subnet.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/application-gateway/media/application-gateway-create-gateway-portal/application-gateway-create-basics.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Application Gateway.** Add a routing rule panel with the listener.

<img src="shots/appgw-listener-rule.webp" width="1265" height="928" loading="lazy" alt="Application Gateway: Add a routing rule panel with the listener.">

- **Priority**: order in which rules are checked.
- **Protocol**: HTTPS here lets the gateway end TLS.
- **Listener type**: Multi site routes by host name.
- **Backend targets**: where matching requests are sent.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/application-gateway/media/application-gateway-create-gateway-portal/application-gateway-create-rule-listener.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Application Gateway.** Add health probe panel.

<img src="shots/appgw-health-probe.webp" width="1400" height="841" loading="lazy" alt="Application Gateway: Add health probe panel.">

- **Path**: URL used to check each backend.
- **Interval (seconds)**: how often the check runs.
- **Unhealthy threshold**: failures before a server gets no traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/application-gateway/media/application-gateway-create-probe-portal/figure4.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Web Application Firewall.** Overview of a Front Door WAF policy in detection mode.

<img src="shots/waf-policy-mode.webp" width="800" height="257" loading="lazy" alt="Web Application Firewall: Overview of a Front Door WAF policy in detection mode.">

- **Policy mode**: Detection only logs, it does not block.
- **Switch to prevention mode**: starts blocking after you checked the logs.
- **Tier**: the Front Door tier the policy belongs to.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/web-application-firewall/media/waf-front-door-rate-limit-configure/waf-policy-mode.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Web Application Firewall.** Panel that assigns managed rule sets.

<img src="shots/waf-managed-rules.webp" width="941" height="632" loading="lazy" alt="Web Application Firewall: Panel that assigns managed rule sets.">

- **Default ruleset**: ready rules against common web attacks, OWASP.
- **Bot Management ruleset**: rules that spot and block bad bots.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/web-application-firewall/media/bot-protection/managed-rule-sets.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Web Application Firewall.** Add custom rule panel with a rate limit.

<img src="shots/waf-rate-limit-rule.webp" width="600" height="1182" loading="lazy" alt="Web Application Firewall: Add custom rule panel with a rate limit.">

- **Rule type**: Rate limit counts requests from a client.
- **Rate limit threshold (requests)**: calls allowed within the duration.
- **Priority**: lower number is checked first.
- **Then**: what to do, here Deny traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/web-application-firewall/media/waf-front-door-rate-limit-configure/custom-rule.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Load Balancer.** Basics tab of the Create load balancer form.

<img src="shots/loadbalancer-create.webp" width="914" height="794" loading="lazy" alt="Load Balancer: Basics tab of the Create load balancer form.">

- **SKU**: Standard is the choice for production.
- **Type**: Public faces the internet, Internal stays in network.
- **Tier**: Global balances across regions, Regional inside one.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/load-balancer/media/quickstart-load-balancer-standard-public-portal/create-standard-load-balancer.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Load Balancer.** Add load balancing rule form.

<img src="shots/loadbalancer-rule.webp" width="1154" height="1330" loading="lazy" alt="Load Balancer: Add load balancing rule form.">

- **Backend port**: port on the servers behind.
- **Health probe**: only healthy servers get new connections.
- **Session persistence**: keeps one client on the same server.
- **Floating IP**: needed for some database clusters.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/load-balancer/media/manage/load-balancing-rule.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Load Balancer.** Add health probe form of a load balancer.

<img src="shots/loadbalancer-health-probe.webp" width="1200" height="799" loading="lazy" alt="Load Balancer: Add health probe form of a load balancer.">

- **Protocol**: TCP checks the port, HTTP checks an answer.
- **Interval**: number of seconds between two checks.
- **Unhealthy threshold**: failed checks before a server is removed.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/load-balancer/media/manage/health-probe.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Network security group.** Panel that adds an inbound security rule.

<img src="shots/nsg-add-rule.webp" width="1200" height="1181" loading="lazy" alt="Network security group: Panel that adds an inbound security rule.">

- **Priority**: lower number wins, first match ends checking.
- **Source**: who may connect, avoid Any.
- **Destination port ranges**: which ports the rule opens or blocks.
- **Action**: the rule will Allow or Deny traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/virtual-network/media/manage-network-security-group/add-security-rule.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Network security group.** Inbound security rules with the default rules.

<img src="shots/nsg-rules.webp" width="1200" height="435" loading="lazy" alt="Network security group: Inbound security rules with the default rules.">

- **DenyAllInBound**: everything else is blocked by default.
- **AllowVnetInBound**: traffic inside the virtual network is allowed.
- **Port**: 3389 open to Any is a security risk.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/virtual-network/media/manage-network-security-group/view-security-rules.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Private endpoint.** Virtual Network step when creating a private endpoint.

<img src="shots/private-endpoint-subnet.webp" width="1400" height="1201" loading="lazy" alt="Private endpoint: Virtual Network step when creating a private endpoint.">

- **Subnet**: where the endpoint gets its private IP.
- **Dynamically allocate IP address**: Azure picks the address for you.
- **DNS**: next step, name must resolve to private IP.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/private-link/media/create-private-endpoint-portal/dynamic-ip-address.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure Firewall.** Add an application rule panel.

<img src="shots/firewall-application-rule.webp" width="613" height="1145" loading="lazy" alt="Azure Firewall: Add an application rule panel.">

- **Destination Type**: allow by name or web category, not IP.
- **TLS inspection**: firewall reads encrypted traffic, Premium only.
- **Source IP Addresses**: which machines the rule covers.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/firewall/media/premium-portal/premium-application-rule.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Azure Firewall.** Overview of a Premium firewall policy.

<img src="shots/firewall-policy.webp" width="1196" height="661" loading="lazy" alt="Azure Firewall: Overview of a Premium firewall policy.">

- **Policy tier**: Premium adds TLS inspection and IDPS.
- **IDPS**: finds and can block known attacks.
- **Parent Policy**: shared base rules for many firewalls.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/firewall/media/premium-portal/premium-policy.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Amazon CloudFront.** This form serves your content from locations close to users.

<img src="shots/aws-cloudfront-create.svg" width="760" height="982" loading="lazy" alt="Amazon CloudFront: This form serves your content from locations close to users.">

- **Origin access**: only CloudFront can read the private bucket.
- **Viewer protocol policy**: users are moved to safe HTTPS.
- **Default TTL**: how long copies stay in the cache.
- **AWS WAF security protections**: blocks harmful web requests early.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-web-creating-console.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon VPC.** This form makes a private network with its subnets, routes and gateways.

<img src="shots/aws-vpc-create.svg" width="760" height="1026" loading="lazy" alt="Amazon VPC: This form makes a private network with its subnets, routes and gateways.">

- **Number of Availability Zones (AZs)**: two zones keep the app running.
- **Number of private subnets**: databases and app servers stay hidden there.
- **NAT gateways**: private servers reach the internet, but nobody reaches in.
- **VPC endpoints**: traffic to Amazon S3 does not use the internet.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/vpc/latest/userguide/create-vpc.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon VPC.** This form makes a firewall group and says which traffic may come in.

<img src="shots/aws-security-group-rule.svg" width="760" height="900" loading="lazy" alt="Amazon VPC: This form makes a firewall group and says which traffic may come in.">

- **Type**: choose the kind of traffic that the rule allows.
- **Port range**: open only the ports that the app needs.
- **Source**: Anywhere-IPv4 lets the whole internet connect, so be careful.
- **VPC**: a security group works only inside one VPC.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/vpc/latest/userguide/working-with-security-group-rules.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon EC2.** This form starts a virtual server.

<img src="shots/aws-ec2-launch.svg" width="760" height="1044" loading="lazy" alt="Amazon EC2: This form starts a virtual server.">

- **Instance type**: choose CPU and memory to match the work.
- **Subnet**: it decides the zone and public or private access.
- **IAM instance profile**: the server needs no stored access keys.
- **Firewall (security groups)**: controls which traffic reaches the server.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-launch-parameters.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon EC2 Auto Scaling.** This form keeps the right number of servers running and adds more under load.

<img src="shots/aws-asg-create.svg" width="760" height="978" loading="lazy" alt="Amazon EC2 Auto Scaling: This form keeps the right number of servers running and adds more under load.">

- **Availability Zones and subnets**: servers spread out and survive zone failure.
- **Min desired capacity**: this many servers always stay ready.
- **Max desired capacity**: a safety limit for growth and cost.
- **Target value**: the group adds or removes servers to hold it.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/autoscaling/ec2/userguide/create-asg-launch-template.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Elastic Load Balancing.** This form makes one front door that shares web requests between healthy targets.

<img src="shots/aws-alb-create.svg" width="760" height="1088" loading="lazy" alt="Elastic Load Balancing: This form makes one front door that shares web requests between healthy targets.">

- **Scheme**: public website or a private internal service.
- **Availability Zones and subnets**: traffic still flows if one zone fails.
- **Health check path**: unhealthy targets stop receiving requests.
- **Choose a target type**: servers, IP addresses or a Lambda function.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/elasticloadbalancing/latest/application/create-application-load-balancer.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Identity, secrets and monitoring

The lines under each picture say what to look at.

<!-- shots:start -->

**App registration.** Expose an API page of an app registration.

<img src="shots/app-registration-expose-api.webp" width="1400" height="892" loading="lazy" alt="App registration: Expose an API page of an app registration.">

- **Application ID URI**: unique name of your API in tokens.
- **Add a scope**: a permission that client apps can ask for.
- **Authorized client applications**: clients that skip the consent question.
- **Certificates & secrets**: how the app proves who it is.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/19dc440b260f50dc24f8f164a52f90034f986100/articles/active-directory/develop/media/quickstart-configure-app-expose-web-apis/portal-02-expose-api.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Managed identity.** Identity page of an app with system assigned identity on.

<img src="shots/managed-identity-system.webp" width="997" height="477" loading="lazy" alt="Managed identity: Identity page of an app with system assigned identity on.">

- **System assigned**: lives and dies with this one resource.
- **User assigned**: separate identity that many resources share.
- **Status**: On creates the identity, then give it roles.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/app-service-managed-service-identity/system-assigned-managed-identity-in-azure-portal.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Role assignment.** Role assignments of a resource group.

<img src="shots/rbac-role-assignments.webp" width="1106" height="675" loading="lazy" alt="Role assignment: Role assignments of a resource group.">

- **Role**: what the member may do.
- **Scope**: assignments from above are shown as Inherited.
- **Type**: user, group, app or managed identity.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/role-based-access-control/media/shared/rg-role-assignments.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Role assignment.** Permissions inside the built-in role Storage Blob Data Reader.

<img src="shots/rbac-role-definition.webp" width="1189" height="656" loading="lazy" alt="Role assignment: Permissions inside the built-in role Storage Blob Data Reader.">

- **Actions**: management operations on the resource.
- **DataActions**: operations on the data itself.
- **Storage Blob Data Reader**: read only, a least privilege role.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/role-based-access-control/media/role-assignments-portal/select-role-permissions.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Key Vault.** Access configuration tab when creating a key vault.

<img src="shots/keyvault-create-access.webp" width="1400" height="393" loading="lazy" alt="Key Vault: Access configuration tab when creating a key vault.">

- **Azure role-based access control (recommended)**: permissions managed with Azure roles.
- **Vault access policy**: older model, set on each vault.
- **Networking**: tab to limit who can reach the vault.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/22e0ade52c247e5d306a78dc9e392d901eb9c198/articles/key-vault/media/rbac/new-vault.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Key Vault.** Access control page of a key vault object.

<img src="shots/keyvault-access-control.webp" width="977" height="519" loading="lazy" alt="Key Vault: Access control page of a key vault object.">

- **Add role assignment**: give an identity a role at this scope.
- **Check access**: see what a user or identity can do.
- **Role assignments**: list of who has which role here.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/22e0ade52c247e5d306a78dc9e392d901eb9c198/articles/key-vault/media/rbac/image-8.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Key Vault.** One version of a secret in a key vault.

<img src="shots/keyvault-secret.webp" width="1118" height="947" loading="lazy" alt="Key Vault: One version of a secret in a key vault.">

- **Secret Identifier**: URL with version, leave version out to follow.
- **Set expiration date?**: marks when the secret must be replaced.
- **Enabled?**: switch a secret off without deleting it.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/22e0ade52c247e5d306a78dc9e392d901eb9c198/articles/key-vault/media/rbac/image-10.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**AWS IAM.** This form makes an identity that a service can use for a limited job.

<img src="shots/aws-iam-role.svg" width="760" height="710" loading="lazy" alt="AWS IAM: This form makes an identity that a service can use for a limited job.">

- **Trusted entity type**: who is allowed to use this role.
- **Permissions policies**: what the role is allowed to do.
- **Use a permissions boundary to control the maximum role permissions**: sets a hard upper limit.
- **Service or use case**: sets the trust policy for that service.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-service.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Application Insights.** Application map showing calls between parts of a system.

<img src="shots/appinsights-application-map.webp" width="633" height="436" loading="lazy" alt="Application Insights: Application map showing calls between parts of a system.">

- **Application map**: shows every dependency and where calls fail.
- **Transaction search**: find one request and its details.
- **Live metrics**: watch traffic and errors as they happen.
- **Failures**: grouped errors and failed requests.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/app/media/app-map/load-initial.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Application Insights.** End-to-end transaction view of a failed request.

<img src="shots/appinsights-transaction.webp" width="1400" height="457" loading="lazy" alt="Application Insights: End-to-end transaction view of a failed request.">

- **End-to-end transaction**: one request followed across all parts.
- **EXCEPTION**: the error behind the failed call.
- **DURATION**: shows which step is slow.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/app/media/availability/end-to-end-transaction-details.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure Monitor.** Condition tab of a log alert rule.

<img src="shots/monitor-alert-rule.webp" width="949" height="486" loading="lazy" alt="Azure Monitor: Condition tab of a log alert rule.">

- **Search query**: KQL query whose result is checked.
- **Actions**: who is told or what runs.
- **Scope**: which resource the alert watches.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/alerts/media/alerts-create-new-alert-rule/alerts-logs-conditions-tab.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Azure dashboard.** Shared dashboard with application and server charts.

<img src="shots/monitor-dashboard.webp" width="1400" height="601" loading="lazy" alt="Azure dashboard: Shared dashboard with application and server charts.">

- **Server response time**: how fast the application answers.
- **Failed requests**: count of errors to alert on.
- **AVAILABILITY**: share of successful availability tests.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/media/visualizations/dashboard.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Log Analytics.** Log query with a result chart.

<img src="shots/loganalytics-query.webp" width="1400" height="986" loading="lazy" alt="Log Analytics: Log query with a result chart.">

- **Time range**: limits the data read, so faster and cheaper.
- **summarize**: groups rows and counts them.
- **Chart**: turns the result into a picture.
- **New alert rule**: make an alert from this query.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2926e3953a77bddc2f7e78d52ea9c7450350255f/articles/azure-monitor/logs/media/log-analytics-tutorial/example-query-output-chart.png">source</a>, 2024, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## AI services

The lines under each picture say what to look at.

<!-- shots:start -->

**Azure OpenAI.** Deploy model panel with tokens per minute limit.

<img src="shots/openai-deploy-quota.webp" width="804" height="1004" loading="lazy" alt="Azure OpenAI: Deploy model panel with tokens per minute limit.">

- **Tokens per Minute Rate Limit (thousands)**: throughput cap of this deployment.
- **Content Filter**: blocks harmful prompts and answers.
- **Model version**: auto update can change behaviour.
- **Enable Dynamic Quota**: may use spare capacity when available.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/how-to/dynamic-quota/dynamic-quota.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Deploy model panel with provisioned throughput units.

<img src="shots/openai-deploy-provisioned.webp" width="684" height="1044" loading="lazy" alt="Azure OpenAI: Deploy model panel with provisioned throughput units.">

- **Deployment type**: Provisioned-Managed reserves capacity for steady latency.
- **Provisioned throughput units (PTU)**: reserved capacity, paid even when idle.
- **Deployment name**: the name your code calls.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/provisioned/deployment-screen.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Quotas page with tokens per minute for each model.

<img src="shots/openai-quotas.webp" width="1139" height="843" loading="lazy" alt="Azure OpenAI: Quotas page with tokens per minute for each model.">

- **Usage/Limit**: quota already given to deployments.
- **Region**: quota is counted per region.
- **Request quota**: ask for more when the limit blocks you.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/quota/quota.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Edit deployment panel choosing a content filter.

<img src="shots/openai-content-filter.webp" width="1400" height="1510" loading="lazy" alt="Azure OpenAI: Edit deployment panel choosing a content filter.">

- **Content Filter**: each deployment can have its own filter.
- **Default**: filter used when you choose nothing.
- **Model name**: the model behind this deployment.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/content-filters/select-filter.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Chat playground with your own data connected.

<img src="shots/openai-playground.webp" width="1400" height="746" loading="lazy" alt="Azure OpenAI: Chat playground with your own data connected.">

- **Add your data**: answers use documents from a search index.
- **Past messages included**: history sent each time, costs tokens.
- **Current token count**: how full the context is.
- **View code**: copy the call into your application.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/quickstarts/chat-playground.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AI Search.** Pricing tier table of a search service.

<img src="shots/search-pricing-tier.webp" width="1243" height="563" loading="lazy" alt="AI Search: Pricing tier table of a search service.">

- **Vector quota**: room for vector indexes per tier.
- **Replicas**: more copies serve more queries and give SLA.
- **Partitions**: more partitions hold more data.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-create-service-portal/select-pricing-tier.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AI Search.** Scale page with replicas and partitions.

<img src="shots/search-scale.webp" width="1093" height="491" loading="lazy" alt="AI Search: Scale page with replicas and partitions.">

- **Replicas**: two for read SLA, three for read and write.
- **Partitions**: add more storage and faster indexing.
- **SEARCH UNITS**: replicas times partitions, this drives cost.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-create-service-portal/settings-scale.png">source</a>, 2022, made smaller, price removed. The portal changes over time.</p>

**AI Search.** Field list of a search index with field attributes.

<img src="shots/search-index-fields.webp" width="1165" height="1117" loading="lazy" alt="AI Search: Field list of a search index with field attributes.">

- **Searchable**: field is used in full text search.
- **Filterable**: field can narrow results, such as by user.
- **Retrievable**: field can be returned in results.
- **Vector profiles**: search settings used by vector fields.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-get-started-portal/index-schema-definition.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**AI Search.** Import wizard step that sets up vectorizing text.

<img src="shots/search-vectorize.webp" width="1225" height="328" loading="lazy" alt="AI Search: Import wizard step that sets up vectorizing text.">

- **Kind**: which service makes the embeddings.
- **Subscription**: where that embedding service is found.
- **Select a multi-service account**: the account that does the vector generation.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-get-started-portal-images/vectorize-your-text.png">source</a>, 2024, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## Key takeaways

- The first page of a create form shows what you can't change easily later: region, tier, partition key, network.
- A setting that you can explain is worth more than ten names.
- Five pictures a day are enough. Repeat them after a day and after a week.

## What next?

- [The duels: 60 choices on one page](#why-cheatsheet) for the choice between two services
- [Why this one, and not that one](#why-story) for the five-step answer
- Free practice accounts exist at Azure and AWS. Open one real create page and compare it with the picture. You can leave the page without creating anything.
