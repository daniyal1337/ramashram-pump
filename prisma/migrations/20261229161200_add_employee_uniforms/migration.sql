-- CreateTable
CREATE TABLE `employee_uniforms` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `item_name` VARCHAR(100) NOT NULL,
    `size` VARCHAR(32) NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `issued_at` DATE NOT NULL,
    `returned_at` DATE NULL,
    `condition` VARCHAR(64) NULL,
    `note` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employee_uniforms_employee_id_issued_at_idx`(`employee_id`, `issued_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `employee_uniforms` ADD CONSTRAINT `employee_uniforms_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

