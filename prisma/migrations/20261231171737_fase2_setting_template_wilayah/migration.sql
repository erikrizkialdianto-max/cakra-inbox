-- CreateTable
CREATE TABLE "CannedResponse" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CannedResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesAreaSetting" (
    "id" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "supervisor" TEXT NOT NULL,
    "coverage" TEXT NOT NULL DEFAULT '',
    "cities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SalesAreaSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CannedResponse_trigger_key" ON "CannedResponse"("trigger");

-- CreateIndex
CREATE UNIQUE INDEX "SalesAreaSetting_area_key" ON "SalesAreaSetting"("area");
