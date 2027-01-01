import { expect, test } from "vitest";
import type { ApiRequest } from "./daily";
import { insertGroups, removeRequest } from "./requestValues";
import type { CredentialSummary } from "./vault";

const request = (body: string): ApiRequest => ({
  method: "POST",
  url: "https://example.com",
  headers: "",
  body,
  checkField: "",
  checkValues: "",
});

test("removing a request renumbers what later ones use", () => {
  const requests = [
    request("first"),
    request("second"),
    request("{{request1.a}} {{request2.b}}"),
    request("{{request3.c}}"),
  ];
  expect(removeRequest(requests, 1).map(({ body }) => body)).toEqual([
    "first",
    "{{request1.a}} {{removed.b}}",
    "{{request2.c}}",
  ]);
});

test("offers the token of an earlier response and the vault's values", () => {
  const login: CredentialSummary = {
    status: "readable",
    id: "1",
    kind: "login",
    name: "Site",
    username: "me",
    url: "",
    expires: null,
  };
  const texts = (part: "headers" | "body") =>
    insertGroups(part, [login], [["user.id", "data.accessToken"]]).flatMap(({ options }) =>
      options.map(({ text }) => text),
    );
  expect(texts("headers")).toContain("Authorization: Bearer {{request1.data.accessToken}}");
  expect(texts("headers")).toContain("Authorization: Basic {{vault.Site.basic}}");
  expect(texts("body")).toContain(
    '{\n  "username": "{{vault.Site.username}}",\n  "password": "{{vault.Site.password}}"\n}',
  );
});
