-- CreateTable
CREATE TABLE `digital_payments` (
    `id` VARCHAR(64) NOT NULL,
    `station_id` VARCHAR(64) NOT NULL,
    `ca_id` VARCHAR(64) NULL,
    `business_date` DATE NOT NULL,
    `paid_at` DATETIME(3) NOT NULL,
    `shift_number` INTEGER NULL,
    `channel` ENUM('PAYTM', 'XTRA_POWER', 'ICICI_PINELABS', 'MISC') NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `reference_no` VARCHAR(100) NULL,
    `note` VARCHAR(500) NULL,
    `created_by_id` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `digital_payments_station_id_business_date_channel_idx`(`station_id`, `business_date`, `channel`),
    INDEX `digital_payments_station_id_paid_at_idx`(`station_id`, `paid_at`),
    INDEX `digital_payments_ca_id_idx`(`ca_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `digital_payments` ADD CONSTRAINT `digital_payments_station_id_fkey` FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `digital_payments` ADD CONSTRAINT `digital_payments_ca_id_fkey` FOREIGN KEY (`ca_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `digital_payments` ADD CONSTRAINT `digital_payments_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

