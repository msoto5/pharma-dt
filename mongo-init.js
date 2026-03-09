// C5 — Read credentials from environment variables (passed via docker-compose)
var appUser = process.env.MONGO_APP_USERNAME || 'pharma_app';
var appPass = process.env.MONGO_APP_PASSWORD;

if (!appPass) {
  throw new Error('MONGO_APP_PASSWORD environment variable is required');
}

var appDb = db.getSiblingDB("pharma-dt");

appDb.createUser({
  user: appUser,
  pwd: appPass,
  roles: [
    {
      role: "readWrite",
      db: "pharma-dt",
    },
  ],
});

print("Created application user '" + appUser + "' with readWrite on 'pharma-dt'");