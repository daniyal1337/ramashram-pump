-- AlterTable
ALTER TABLE `ca_deposits` ADD COLUMN `drop_no` VARCHAR(32) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `ca_deposits_drop_no_key` ON `ca_deposits`(`drop_no`);
