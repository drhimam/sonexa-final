jest.mock("dexie", () => {
  return class {
    static instances = [];

    constructor(name) {
      this.name = name;
      this.constructor.instances.push(this);
    }

    version() {
      return { stores: jest.fn() };
    }

    close() {}

    async open() {
      return this;
    }
  };
});

import Dexie from "dexie";
import { accountDatabaseName, db, switchAccountDatabase } from "./db";

test("uses a separate local database for each account", async () => {
  expect(accountDatabaseName("user-a")).not.toBe(accountDatabaseName("user-b"));
  expect(accountDatabaseName(null)).toBe("sonexa-guest");

  await switchAccountDatabase("user-a");
  expect(db.name).toBe("sonexa-account-user-a");
  await switchAccountDatabase("user-b");

  expect(db.name).toBe("sonexa-account-user-b");
  expect(Dexie.instances[Dexie.instances.length - 1].name).toBe("sonexa-account-user-b");
  expect(Dexie.instances[Dexie.instances.length - 2].name).toBe("sonexa-account-user-a");
});
