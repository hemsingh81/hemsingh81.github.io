---
title: The API that answered with a web page
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-ingress-gateway, k8s-networking
summary: Repair an Ingress so that each path reaches the right service and the browser trusts the certificate.
---

## Story

Vivek puts the web shop and its API behind one address, `shop.example.com`. The home page works. But the call to `/api/orders` returns a web page with "Not found", and the app shows "Unexpected token < in JSON". Vivek thinks the order of the paths is wrong. He moves `/api` to the top, and nothing changes. When he calls only `/api`, he gets a different error: 503. And the browser shows a warning, because it gets a certificate that doesn't belong to this address. So there are three faults in one short file. An Ingress is the list of rules for requests that come from outside.

## Your task

The two Services are correct. Change only the Ingress.

1. `/api` and everything below it, such as `/api/orders/7`, goes to the Service `api`.
2. Everything else goes to the Service `web`. This includes `/apis-explained`, a page for customers.
3. Each rule uses a port that the Service really has, and the path type `Exact` or `Prefix`.
4. Use the certificate in the Secret `shop-tls` for `shop.example.com`.

## Starter

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - name: http
      port: 80
      targetPort: 3000
---
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app: api
  ports:
    - name: http
      port: 80
      targetPort: 8080      # the container of the API listens here
---
# Work here.
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
spec:
  ingressClassName: public
  tls:
    - hosts:
        - www.shop.example.com
      secretName: shop-tls
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Exact
            backend:
              service:
                name: api
                port:
                  number: 8080
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
```

## Check

```js
const ing = docs.filter((d) => d.kind === "Ingress");
const HOST = "shop.example.com";
const parts = (p) => String(p).split("/").filter(Boolean);
const paths = () => {
  ok(ing.length > 0, "There is no Ingress in the file.");
  const all = ing.flatMap((i) => i.spec?.rules || []).filter((r) => r.host === HOST).flatMap((r) => r.http?.paths || []);
  ok(all.length > 0, `No rule is for the host ${HOST}.`);
  return all;
};
// The rules of Kubernetes: Exact wins, then the longest prefix. A prefix is compared word by word between the slashes.
const route = (url) => {
  const hit = paths().filter((p) => (p.pathType === "Exact" ? p.path === url : p.pathType === "Prefix" && parts(p.path).every((x, i) => parts(url)[i] === x)));
  hit.sort((a, b) => (b.pathType === "Exact") - (a.pathType === "Exact") || String(b.path).length - String(a.path).length);
  return hit[0]?.backend?.service;
};
const goes = (url, name) => equal(route(url)?.name ?? "nobody", name, `A request for ${url} reaches the wrong service.`);

test("The API gets /api and everything below it", () => {
  for (const u of ["/api", "/api/orders", "/api/orders/7"]) goes(u, "api");
});

test("All other pages come from the web shop", () => {
  for (const u of ["/", "/cart", "/apis-explained", "/help/api"]) goes(u, "web");
});

test("All controllers understand the paths in the same way", () => {
  for (const p of paths()) ok(["Exact", "Prefix"].includes(p.pathType), `The path ${p.path} has the pathType ${p.pathType}. What it means depends on the controller.`);
});

test("Each rule uses a port that the Service has", () => {
  for (const p of paths()) {
    const b = p.backend?.service || {};
    const s = docs.find((d) => d.kind === "Service" && d.metadata?.name === b.name);
    ok(s, `The path ${p.path} goes to the Service ${b.name}, and this Service doesn't exist.`);
    ok((s.spec?.ports || []).some((x) => (b.port?.name ? x.name === b.port.name : x.port === b.port?.number)), `The Service ${b.name} has no port ${b.port?.name ?? b.port?.number}.`);
  }
});

test("The browser gets the certificate for this address", () => {
  const t = ing.flatMap((i) => i.spec?.tls || []).filter((x) => (x.hosts || []).includes(HOST));
  ok(t.length > 0, `No entry under tls is for ${HOST}, so the browser gets another certificate.`);
  equal([...new Set(t.map((x) => x.secretName))], ["shop-tls"], "The name of the Secret with the certificate is wrong.");
});

test("The Services are not changed", () => {
  const p = (n) => docs.find((d) => d.kind === "Service" && d.metadata?.name === n)?.spec?.ports?.map((x) => [x.port, x.targetPort]);
  equal([p("web"), p("api")], [[[80, 3000]], [[80, 8080]]], "The ports of the Services have changed.");
});
```

## Hint 1

The order of the paths has no meaning. Kubernetes takes the longest path that fits. So ask: does the path `/api` fit the request `/api/orders` at all? Look at `pathType`.

## Hint 2

The Ingress speaks to the Service, not to the container. Which number does the Service offer to its callers?

## Hint 3

You change three words: `Exact`, the number `8080` in the Ingress, and the host under `tls`. `Prefix` compares whole words between the slashes. So `/api` fits `/api/orders`, but not `/apis-explained`.

## Solution

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - name: http
      port: 80
      targetPort: 3000
---
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app: api
  ports:
    - name: http
      port: 80
      targetPort: 8080
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
spec:
  ingressClassName: public
  tls:
    - hosts:
        - shop.example.com      # the same host as in the rule
      secretName: shop-tls
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix    # /api and everything below it
            backend:
              service:
                name: api
                port:
                  number: 80    # the port of the Service, not of the container
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
```

## Why it works

Many web frameworks check their routes from top to bottom. An Ingress doesn't: the longest path that fits wins, and `Exact` wins over `Prefix`. That is why Vivek's change of the order did nothing.

A request passes two doors: from the Ingress to the Service, then from the Service to the container. Each door has its own number. If you use the name of the port, `http`, you write no number and can't mix them.

An Ingress alone does nothing. A controller in the cluster reads it and does the work, so test the result with a real request. The Secret must be in the same namespace as the Ingress. For new projects, look at the Gateway API too. New features go there, because Kubernetes no longer extends Ingress.

## Try next

Add a third path, `/api/reports`, that goes to the Service `web`. Put it at the end of the list. Which service gets `/api/reports/2026`, and which gets `/api/orders`? Run it: all checks stay green, because the length counts, not the order.
