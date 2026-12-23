/* Official Azure icons inside flowchart diagrams */
/* ---------- Official Azure icons inside flowchart diagrams ----------
   Any flowchart box whose label names an Azure service gets that service's
   official icon (Microsoft Azure architecture icons, see icons/azure/NOTICE.md)
   above the name. The earliest service named in a label wins. */
const AZ_ICONS = [
  [/Foundry Agent Service|Agent Service/, "foundry-agent-service"],
  [/Foundry IQ/, "foundry-iq"],
  [/Foundry Models/, "foundry-models"],
  [/Azure OpenAI/, "azure-openai"],
  [/Foundry Local/, "foundry-local"],
  [/Microsoft Foundry|AI Foundry|\bFoundry\b(?! Tools| Local)/, "foundry"],
  [/Foundry Tools|AI Services|Cognitive Services/, "ai-services"],
  [/Content Safety|Prompt Shields/, "content-safety"],
  [/Document Intelligence|Content Understanding|Form Recognizer/, "document-intelligence"],
  [/AI Speech|Speech service|Speech SDK|Voice Live/, "speech"],
  [/AI Vision|Computer Vision/, "vision"],
  [/AI Language|Language service/, "language"],
  [/Translator/, "translator"],
  [/Video Indexer/, "video-indexer"],
  [/Azure Machine Learning|Azure ML\b/, "machine-learning"],
  [/AI Search|Cognitive Search/, "ai-search"],
  [/Bot Service/, "bot-service"],
  [/AI Gateway/, "ai-gateway"],
  [/Front Door/, "front-door"],
  [/Application Gateway for Containers/, "app-gateway-containers"],
  [/Application Gateway|App Gateway/, "app-gateway"],
  [/Traffic Manager/, "traffic-manager"],
  [/Azure DNS|DNS zone/, "dns"],
  [/Load Balancer/, "load-balancer"],
  [/Azure Firewall/, "firewall"],
  [/NAT Gateway/, "nat"],
  [/[Pp]rivate [Ee]ndpoint/, "private-endpoint"],
  [/Private Link/, "private-link"],
  [/\bVNet\b|Virtual Network/, "vnet"],
  [/\bWAF\b/, "waf"],
  [/API Management|\bAPIM\b/, "apim"],
  [/Web PubSub/, "web-pubsub"],
  [/SignalR/, "signalr"],
  [/Notification Hubs?/, "notification-hubs"],
  [/Communication Services/, "communication-services"],
  [/Container Apps?\b|\bACA\b/, "container-apps"],
  [/\bAKS\b|Kubernetes Service/, "aks"],
  [/Container Registry|\bACR\b/, "container-registry"],
  [/Container Instances|\bACI\b/, "container-instances"],
  [/Static Web Apps/, "static-web-apps"],
  [/App Service/, "app-service"],
  [/Azure Functions|Durable Functions|Function App|Flex Consumption/, "functions"],
  [/Logic Apps/, "logic-apps"],
  [/Azure Batch/, "batch"],
  [/VM Scale Sets?|Virtual Machine Scale Sets?|Scale Sets?|\bVMSS\b/, "vmss"],
  [/Virtual Machines?(?! Scale)|\bVMs?\b(?! Scale)/, "vm"],
  [/Service Bus/, "service-bus"],
  [/Event Hubs?/, "event-hubs"],
  [/Event Grid/, "event-grid"],
  [/Azure Storage Queues?|Storage Queues?|Queue Storage/, "storage-queue"],
  [/Cosmos DB/, "cosmos-db"],
  [/Azure SQL Managed Instance|SQL Managed Instance/, "sql-managed-instance"],
  [/Azure SQL|SQL Database|Hyperscale/, "sql-database"],
  [/PostgreSQL/, "postgresql"],
  [/Managed Instance for Apache Cassandra/, "cassandra"],
  [/Managed Redis|Cache for Redis|\bRedis\b/, "managed-redis"],
  [/Blob|ADLS|Data Lake Storage/, "blob"],
  [/Storage account|Azure Storage|Table Storage/, "storage"],
  [/Stream Analytics/, "stream-analytics"],
  [/Databricks/, "databricks"],
  [/Data Factory/, "data-factory"],
  [/Data Explorer|\bADX\b/, "data-explorer"],
  [/Synapse/, "synapse"],
  [/Key Vault/, "key-vault"],
  [/[Mm]anaged [Ii]dentit/, "managed-identity"],
  [/External ID/, "external-id"],
  [/Application Insights|App Insights/, "app-insights"],
  [/Log Analytics/, "log-analytics"],
  [/Azure Monitor/, "monitor"],
  [/Grafana/, "grafana"],
  [/App Configuration/, "app-configuration"],
  [/Azure Maps/, "maps"],
  [/Load Testing/, "load-testing"],
  [/Chaos Studio/, "chaos-studio"],
  [/Defender/, "defender"],
  [/Sentinel/, "sentinel"],
  [/Azure Policy/, "policy"],
  [/Cost Management/, "cost-management"],
  [/Site Recovery|Recovery Services/, "recovery-vault"],
  [/Azure DevOps/, "azure-devops"],
];
const AZ_PEOPLE = [
  [/^(Users?|Customers?|Clients?|Shoppers|Viewers|Riders?|Creators?)$/i, "users"],
  [/^(Web browser|Browser)$/i, "browser"],
  [/^(Mobile apps?|Mobile)$/i, "mobile"],
];
const azIconFor = (label) => {
  const plain = label.replace(/<[^>]+>/g, " ");
  const first = label.split(/<br\s*\/?>/i)[0].replace(/<[^>]+>/g, "").trim();
  for (const [re, slug] of AZ_PEOPLE) if (re.test(first)) return slug;
  let best = null;
  for (const [re, slug] of AZ_ICONS) {
    const m = re.exec(plain);
    if (m && (!best || m.index < best.at || (m.index === best.at && m[0].length > best.len))) best = { at: m.index, len: m[0].length, slug };
  }
  return best && best.slug;
};
export const withAzureIcons = (src) => {
  if (!/^\s*(flowchart|graph)\b/.test(src)) return src;
  return src.split("\n").map((line) => {
    if (/^\s*(subgraph|classDef|class |style |click |linkStyle|%%)/.test(line)) return line;
    return line.replace(/(\b[\w-]+\s*)(\[\[|\[\(|\(\[|\(\(|\[\/|\[\\|\{\{|\[|\(|\{|>)"([^"]*)"/g, (all, id, open, label) => {
      if (/<img/i.test(label)) return all;
      const slug = azIconFor(label);
      if (!slug) return all;
      return `${id}${open}"<img src='icons/azure/${slug}.svg' width='40' height='40' alt=''/><br/>${label}"`;
    });
  }).join("\n");
};
