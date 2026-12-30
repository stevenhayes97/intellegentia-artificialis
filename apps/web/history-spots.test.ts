import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { currentVisitId, enterVisit, replaceAddress } from "./src/history-spots.ts";

type Visit = { state: { visitId?: string } | null; hash: string };

/** A browser history of visits, enough for the module: links add a visit, `go` moves between them. */
function fakeBrowser(firstHash: string) {
  const visits: Visit[] = [{ state: null, hash: firstHash }];
  let index = 0;
  const g = globalThis as Record<string, unknown>;
  g.location = {
    get hash() {
      return visits[index]!.hash;
    },
  };
  g.history = {
    get state() {
      return visits[index]!.state;
    },
    replaceState(state: Visit["state"], _title: string, hash?: string) {
      visits[index] = { state, hash: hash ?? visits[index]!.hash };
    },
  };
  return {
    follow(hash: string) {
      if (hash === visits[index]!.hash) visits[index] = { state: null, hash };
      else {
        visits.splice(++index);
        visits.push({ state: null, hash });
      }
      enterVisit();
    },
    go(step: number) {
      index += step;
      enterVisit();
    },
  };
}

describe("visits in the browser's history", () => {
  let browser: ReturnType<typeof fakeBrowser>;
  let first: string;

  beforeEach(() => {
    browser = fakeBrowser("#grammar");
    enterVisit();
    first = currentVisitId();
  });

  // Checks that Back and Forward return to the visits the reader made, by id.
  // The scroll position and kept text are filed under this id, so a wrong one would restore another page's spot.
  it("finds the same visit again on Back and Forward", () => {
    browser.follow("#word/et");
    const word = currentVisitId();
    assert.notEqual(word, first);
    browser.go(-1);
    assert.equal(currentVisitId(), first);
    browser.go(1);
    assert.equal(currentVisitId(), word);
  });

  // Checks that opening a page again from a link is a new visit, which starts at the top.
  it("makes a new visit for a link to a page seen before", () => {
    browser.follow("#word/et");
    browser.follow("#grammar");
    assert.notEqual(currentVisitId(), first);
  });

  // Checks that clicking a link to the page already open keeps the visit.
  // The browser drops the stored id in that case, and the reader's place would be lost with it.
  it("keeps the visit when a link leads to the open page", () => {
    browser.follow("#grammar");
    assert.equal(currentVisitId(), first);
  });

  // Checks that choosing a tab keeps the visit, and that the menu link to the plain page is then a new one.
  it("keeps the visit when a tab changes the address", () => {
    replaceAddress("#grammar/set-phrases");
    enterVisit();
    assert.equal(currentVisitId(), first);
    browser.follow("#grammar");
    assert.notEqual(currentVisitId(), first);
  });
});
