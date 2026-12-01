-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Nov 13, 2026 at 07:29 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `smart_waste_db`
--

-- --------------------------------------------------------

--
-- Table structure for table `bins`
--

CREATE TABLE `bins` (
  `id` int(11) NOT NULL,
  `name` varchar(50) NOT NULL,
  `waste_type` enum('Paper','Plastic','Biodegradable') NOT NULL,
  `fill_percent` decimal(5,2) NOT NULL DEFAULT 0.00,
  `distance_cm` decimal(6,2) DEFAULT NULL,
  `bin_height_cm` decimal(6,2) NOT NULL DEFAULT 60.00,
  `status` enum('Empty','Normal','Half','Almost Full','Full') NOT NULL DEFAULT 'Empty',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `bins`
--

INSERT INTO `bins` (`id`, `name`, `waste_type`, `fill_percent`, `distance_cm`, `bin_height_cm`, `status`, `updated_at`) VALUES
(1, 'Bin 1 - Paper', 'Paper', 88.33, 7.00, 60.00, 'Almost Full', '2026-10-20 20:50:09'),
(2, 'Bin 2 - Plastic', 'Plastic', 0.00, 116.00, 60.00, 'Empty', '2026-10-20 20:50:09'),
(3, 'Bin 3 - Biodegradable', 'Biodegradable', 0.00, 72.00, 60.00, 'Empty', '2026-10-20 20:50:09');

-- --------------------------------------------------------

--
-- Table structure for table `detection_logs`
--

CREATE TABLE `detection_logs` (
  `id` int(11) NOT NULL,
  `waste_type` varchar(30) NOT NULL,
  `confidence` decimal(5,2) NOT NULL,
  `action_taken` varchar(50) NOT NULL,
  `gate_angle` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `detection_logs`
--

INSERT INTO `detection_logs` (`id`, `waste_type`, `confidence`, `action_taken`, `gate_angle`, `created_at`) VALUES
(1, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 11:38:15'),
(2, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 11:38:33'),
(3, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 11:39:39'),
(4, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 11:40:29'),
(5, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 11:40:43'),
(6, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 11:40:52'),
(7, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 11:41:04'),
(8, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:06:18'),
(9, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:06:30'),
(10, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:06:51'),
(11, 'Paper', 50.19, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:07:00'),
(12, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 12:07:15'),
(13, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 12:07:22'),
(14, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 12:07:28'),
(15, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 12:07:38'),
(16, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 12:07:47'),
(17, 'Plastic', 100.00, 'FLAP_GATE', 150, '2026-10-19 12:10:24'),
(18, 'Plastic', 99.97, 'FLAP_GATE', 150, '2026-10-19 12:10:33'),
(19, 'Plastic', 99.95, 'FLAP_GATE', 150, '2026-10-19 12:10:43'),
(20, 'Paper', 95.51, 'FLAP_GATE', 30, '2026-10-19 12:10:58'),
(21, 'Paper', 95.56, 'FLAP_GATE', 30, '2026-10-19 12:11:13'),
(22, 'Paper', 57.34, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:11:28'),
(23, 'Plastic', 100.00, 'FLAP_GATE', 150, '2026-10-19 12:11:48'),
(24, 'Biodegradable', 71.93, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:11:58'),
(25, 'Biodegradable', 71.93, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-19 12:12:11'),
(26, 'Plastic', 100.00, 'FLAP_GATE', 150, '2026-10-19 12:12:16'),
(27, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 12:37:06'),
(28, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 12:37:23'),
(29, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 12:37:25'),
(30, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 12:37:29'),
(31, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 13:08:25'),
(32, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 13:08:32'),
(33, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:21:41'),
(34, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:21:49'),
(35, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:21:49'),
(36, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:21:49'),
(37, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:21:49'),
(38, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 13:21:51'),
(39, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:59:21'),
(40, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 13:59:37'),
(41, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 14:00:35'),
(42, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 14:00:43'),
(43, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:00:51'),
(44, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 14:01:05'),
(45, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:01:31'),
(46, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(47, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(48, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(49, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(50, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(51, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(52, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(53, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(54, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(55, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(56, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(57, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(58, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(59, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(60, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(61, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(62, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(63, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:07'),
(64, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(65, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(66, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(67, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(68, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(69, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(70, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(71, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(72, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(73, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(74, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(75, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(76, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(77, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(78, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(79, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(80, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(81, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(82, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(83, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(84, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(85, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(86, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(87, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(88, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(89, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(90, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(91, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(92, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(93, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(94, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:08'),
(95, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(96, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(97, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(98, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(99, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(100, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(101, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(102, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(103, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(104, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(105, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(106, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(107, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(108, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(109, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(110, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(111, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(112, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(113, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(114, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(115, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(116, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:35:09'),
(117, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 14:37:02'),
(118, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 14:37:08'),
(119, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 14:37:11'),
(120, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 17:00:23'),
(121, 'Paper', 95.00, 'FLAP_GATE', 30, '2026-10-19 17:00:34'),
(122, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-19 17:08:15'),
(123, 'Biodegradable', 95.00, 'FLAP_GATE', 90, '2026-10-19 17:08:20'),
(124, 'Paper', 99.78, 'FLAP_GATE', 30, '2026-10-20 19:43:39'),
(125, 'Paper', 98.80, 'FLAP_GATE', 30, '2026-10-20 19:45:36'),
(126, 'Paper', 99.80, 'FLAP_GATE', 30, '2026-10-20 19:46:33'),
(127, 'Paper', 83.83, 'FLAP_GATE', 30, '2026-10-20 19:46:41'),
(128, 'Paper', 99.96, 'FLAP_GATE', 30, '2026-10-20 19:46:42'),
(129, 'Paper', 99.99, 'FLAP_GATE', 30, '2026-10-20 19:46:42'),
(130, 'Paper', 95.43, 'FLAP_GATE', 30, '2026-10-20 20:52:55'),
(131, 'Paper', 48.92, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-20 20:53:23'),
(132, 'Paper', 80.12, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-20 20:53:43'),
(133, 'Paper', 99.89, 'FLAP_GATE', 30, '2026-10-20 20:53:48'),
(134, 'Plastic', 75.87, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-20 20:54:40'),
(135, 'Plastic', 93.68, 'FLAP_GATE', 150, '2026-10-20 20:54:45'),
(136, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-21 03:02:50'),
(137, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-21 03:03:00'),
(138, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-21 03:03:10'),
(139, 'Biodegradable', 77.76, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-21 04:08:27'),
(140, 'Paper', 86.70, 'FLAP_GATE', 30, '2026-10-21 04:08:37'),
(141, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-21 04:09:37'),
(142, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-21 04:09:40'),
(143, 'Plastic', 95.00, 'FLAP_GATE', 150, '2026-10-21 04:54:01'),
(144, 'Paper', 92.19, 'FLAP_GATE', 30, '2026-10-21 04:55:45'),
(145, 'Biodegradable', 47.47, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-21 04:55:50'),
(146, 'Biodegradable', 43.83, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-21 04:55:52'),
(147, 'Plastic', 76.00, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-21 04:55:52'),
(148, 'Plastic', 39.53, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-21 04:55:58'),
(149, 'Paper', 99.97, 'FLAP_GATE', 30, '2026-10-21 04:56:06'),
(150, 'Paper', 99.98, 'FLAP_GATE', 30, '2026-10-21 04:56:10'),
(151, 'Paper', 51.39, 'REJECTED_LOW_CONFIDENCE', NULL, '2026-10-21 04:56:40'),
(152, 'Paper', 98.06, 'FLAP_GATE', 30, '2026-10-21 04:56:47');

-- --------------------------------------------------------

--
-- Table structure for table `fill_history`
--

CREATE TABLE `fill_history` (
  `id` int(11) NOT NULL,
  `bin_id` int(11) NOT NULL,
  `fill_percent` decimal(5,2) NOT NULL,
  `distance_cm` decimal(6,2) DEFAULT NULL,
  `recorded_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `fill_history`
--

INSERT INTO `fill_history` (`id`, `bin_id`, `fill_percent`, `distance_cm`, `recorded_at`) VALUES
(1, 2, 96.67, 2.00, '2026-10-20 16:00:31'),
(2, 1, 33.33, 40.00, '2026-10-20 19:11:55'),
(3, 2, 41.67, 35.00, '2026-10-20 19:11:55'),
(4, 3, 8.33, 55.00, '2026-10-20 19:11:55'),
(5, 2, 13.33, 52.00, '2026-10-20 20:15:22'),
(6, 2, 0.00, 118.00, '2026-10-20 20:49:04'),
(7, 3, 0.00, 87.00, '2026-10-20 20:49:04'),
(8, 1, 88.33, 7.00, '2026-10-20 20:50:09'),
(9, 2, 0.00, 116.00, '2026-10-20 20:50:09'),
(10, 3, 0.00, 72.00, '2026-10-20 20:50:09');

-- --------------------------------------------------------

--
-- Table structure for table `ml_predictions`
--

CREATE TABLE `ml_predictions` (
  `id` int(11) NOT NULL,
  `paper` decimal(6,4) DEFAULT NULL,
  `plastic` decimal(6,4) DEFAULT NULL,
  `bio` decimal(6,4) DEFAULT NULL,
  `winner` varchar(30) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `ml_predictions`
--

INSERT INTO `ml_predictions` (`id`, `paper`, `plastic`, `bio`, `winner`, `created_at`) VALUES
(1, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 11:38:15'),
(2, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 11:38:33'),
(3, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 11:39:38'),
(4, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 12:06:18'),
(5, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 12:06:30'),
(6, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 12:06:51'),
(7, 0.5019, 0.0389, 0.4592, 'Paper', '2026-10-19 12:07:00'),
(8, 0.0000, 1.0000, 0.0000, 'Plastic', '2026-10-19 12:10:24'),
(9, 0.0002, 0.9997, 0.0001, 'Plastic', '2026-10-19 12:10:33'),
(10, 0.0004, 0.9995, 0.0001, 'Plastic', '2026-10-19 12:10:43'),
(11, 0.9551, 0.0321, 0.0128, 'Paper', '2026-10-19 12:10:58'),
(12, 0.9556, 0.0178, 0.0265, 'Paper', '2026-10-19 12:11:13'),
(13, 0.5734, 0.4229, 0.0037, 'Paper', '2026-10-19 12:11:28'),
(14, 0.0000, 1.0000, 0.0000, 'Plastic', '2026-10-19 12:11:48'),
(15, 0.2634, 0.0174, 0.7193, 'Biodegradable', '2026-10-19 12:11:58'),
(16, 0.2634, 0.0174, 0.7193, 'Biodegradable', '2026-10-19 12:12:11'),
(17, 0.0000, 1.0000, 0.0000, 'Plastic', '2026-10-19 12:12:16'),
(18, 0.9978, 0.0020, 0.0001, 'Paper', '2026-10-20 19:43:39'),
(19, 0.9880, 0.0115, 0.0004, 'Paper', '2026-10-20 19:45:36'),
(20, 0.9980, 0.0020, 0.0000, 'Paper', '2026-10-20 19:46:33'),
(21, 0.8383, 0.1616, 0.0001, 'Paper', '2026-10-20 19:46:41'),
(22, 0.9996, 0.0004, 0.0000, 'Paper', '2026-10-20 19:46:42'),
(23, 0.9999, 0.0001, 0.0000, 'Paper', '2026-10-20 19:46:42'),
(24, 0.9543, 0.0404, 0.0053, 'Paper', '2026-10-20 20:52:55'),
(25, 0.4892, 0.2303, 0.2805, 'Paper', '2026-10-20 20:53:23'),
(26, 0.8012, 0.1900, 0.0088, 'Paper', '2026-10-20 20:53:43'),
(27, 0.9989, 0.0005, 0.0006, 'Paper', '2026-10-20 20:53:48'),
(28, 0.1075, 0.7587, 0.1338, 'Plastic', '2026-10-20 20:54:40'),
(29, 0.0552, 0.9368, 0.0080, 'Plastic', '2026-10-20 20:54:45'),
(30, 0.2217, 0.0007, 0.7776, 'Biodegradable', '2026-10-21 04:08:27'),
(31, 0.8670, 0.0000, 0.1329, 'Paper', '2026-10-21 04:08:37'),
(32, 0.9219, 0.0406, 0.0375, 'Paper', '2026-10-21 04:55:45'),
(33, 0.3798, 0.1454, 0.4747, 'Biodegradable', '2026-10-21 04:55:50'),
(34, 0.3260, 0.2357, 0.4383, 'Biodegradable', '2026-10-21 04:55:52'),
(35, 0.1201, 0.7600, 0.1199, 'Plastic', '2026-10-21 04:55:52'),
(36, 0.2286, 0.3953, 0.3761, 'Plastic', '2026-10-21 04:55:58'),
(37, 0.9997, 0.0000, 0.0003, 'Paper', '2026-10-21 04:56:06'),
(38, 0.9998, 0.0000, 0.0002, 'Paper', '2026-10-21 04:56:10'),
(39, 0.5139, 0.1964, 0.2898, 'Paper', '2026-10-21 04:56:40'),
(40, 0.9806, 0.0147, 0.0046, 'Paper', '2026-10-21 04:56:47');

-- --------------------------------------------------------

--
-- Table structure for table `system_commands`
--

CREATE TABLE `system_commands` (
  `id` int(11) NOT NULL,
  `waste_type` enum('Paper','Plastic','Biodegradable') NOT NULL,
  `confidence` decimal(5,2) NOT NULL,
  `gate_angle` int(11) NOT NULL,
  `status` enum('pending','processing','done') NOT NULL DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `system_commands`
--

INSERT INTO `system_commands` (`id`, `waste_type`, `confidence`, `gate_angle`, `status`, `created_at`) VALUES
(1, 'Paper', 95.00, 30, 'done', '2026-10-19 11:40:29'),
(2, 'Paper', 95.00, 30, 'done', '2026-10-19 11:40:43'),
(3, 'Paper', 95.00, 30, 'done', '2026-10-19 11:40:52'),
(4, 'Plastic', 95.00, 150, 'done', '2026-10-19 11:41:04'),
(5, 'Plastic', 95.00, 150, 'done', '2026-10-19 12:07:15'),
(6, 'Paper', 95.00, 30, 'done', '2026-10-19 12:07:22'),
(7, 'Paper', 95.00, 30, 'done', '2026-10-19 12:07:28'),
(8, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 12:07:38'),
(9, 'Paper', 95.00, 30, 'done', '2026-10-19 12:07:47'),
(10, 'Plastic', 100.00, 150, 'done', '2026-10-19 12:10:24'),
(11, 'Plastic', 99.97, 150, 'done', '2026-10-19 12:10:33'),
(12, 'Plastic', 99.95, 150, 'done', '2026-10-19 12:10:43'),
(13, 'Paper', 95.51, 30, 'done', '2026-10-19 12:10:58'),
(14, 'Paper', 95.56, 30, 'done', '2026-10-19 12:11:13'),
(15, 'Plastic', 100.00, 150, 'done', '2026-10-19 12:11:48'),
(16, 'Plastic', 100.00, 150, 'done', '2026-10-19 12:12:16'),
(17, 'Paper', 95.00, 30, 'done', '2026-10-19 12:37:06'),
(18, 'Paper', 95.00, 30, 'done', '2026-10-19 12:37:23'),
(19, 'Plastic', 95.00, 150, 'done', '2026-10-19 12:37:25'),
(20, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 12:37:29'),
(21, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 13:08:25'),
(22, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 13:08:32'),
(23, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:21:41'),
(24, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:21:49'),
(25, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:21:49'),
(26, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:21:49'),
(27, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:21:49'),
(28, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 13:21:51'),
(29, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:59:21'),
(30, 'Plastic', 95.00, 150, 'done', '2026-10-19 13:59:37'),
(31, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 14:00:35'),
(32, 'Paper', 95.00, 30, 'done', '2026-10-19 14:00:43'),
(33, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:00:51'),
(34, 'Paper', 95.00, 30, 'done', '2026-10-19 14:01:05'),
(35, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:01:31'),
(36, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(37, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(38, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(39, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(40, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(41, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(42, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(43, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(44, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(45, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(46, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(47, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(48, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(49, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(50, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(51, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:07'),
(52, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:07'),
(53, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:07'),
(54, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(55, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(56, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(57, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(58, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(59, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(60, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(61, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(62, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:08'),
(63, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(64, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(65, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:08'),
(66, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(67, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(68, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(69, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(70, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(71, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(72, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(73, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(74, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(75, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(76, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(77, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(78, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:08'),
(79, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(80, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(81, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(82, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(83, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(84, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:08'),
(85, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(86, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(87, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(88, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(89, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(90, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(91, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(92, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(93, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(94, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:09'),
(95, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(96, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(97, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(98, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:09'),
(99, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(100, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(101, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(102, 'Plastic', 95.00, 150, 'processing', '2026-10-19 14:35:09'),
(103, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(104, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(105, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(106, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:35:09'),
(107, 'Plastic', 95.00, 150, 'done', '2026-10-19 14:37:02'),
(108, 'Paper', 95.00, 30, 'done', '2026-10-19 14:37:08'),
(109, 'Paper', 95.00, 30, 'done', '2026-10-19 14:37:11'),
(110, 'Plastic', 95.00, 150, 'done', '2026-10-19 17:00:23'),
(111, 'Paper', 95.00, 30, 'done', '2026-10-19 17:00:34'),
(112, 'Plastic', 95.00, 150, 'done', '2026-10-19 17:08:15'),
(113, 'Biodegradable', 95.00, 90, 'done', '2026-10-19 17:08:20'),
(114, 'Paper', 95.00, 30, 'done', '2026-10-20 19:16:41'),
(115, 'Paper', 99.78, 30, 'processing', '2026-10-20 19:43:39'),
(116, 'Paper', 98.80, 30, 'done', '2026-10-20 19:45:36'),
(117, 'Paper', 99.80, 30, 'processing', '2026-10-20 19:46:33'),
(118, 'Paper', 83.83, 30, 'processing', '2026-10-20 19:46:41'),
(119, 'Paper', 99.96, 30, 'done', '2026-10-20 19:46:42'),
(120, 'Paper', 99.99, 30, 'done', '2026-10-20 19:46:42'),
(121, 'Paper', 95.43, 30, 'done', '2026-10-20 20:52:55'),
(122, 'Paper', 99.89, 30, 'done', '2026-10-20 20:53:48'),
(123, 'Plastic', 93.68, 150, 'processing', '2026-10-20 20:54:45'),
(124, 'Plastic', 95.00, 150, 'pending', '2026-10-21 03:02:50'),
(125, 'Plastic', 95.00, 150, 'pending', '2026-10-21 03:03:00'),
(126, 'Plastic', 95.00, 150, 'pending', '2026-10-21 03:03:10'),
(127, 'Paper', 86.70, 30, 'pending', '2026-10-21 04:08:37'),
(128, 'Plastic', 95.00, 150, 'pending', '2026-10-21 04:09:37'),
(129, 'Plastic', 95.00, 150, 'pending', '2026-10-21 04:09:40'),
(130, 'Plastic', 95.00, 150, 'pending', '2026-10-21 04:54:01'),
(131, 'Paper', 92.19, 30, 'pending', '2026-10-21 04:55:45'),
(132, 'Paper', 99.97, 30, 'pending', '2026-10-21 04:56:06'),
(133, 'Paper', 99.98, 30, 'pending', '2026-10-21 04:56:10'),
(134, 'Paper', 98.06, 30, 'pending', '2026-10-21 04:56:47');

-- --------------------------------------------------------

--
-- Table structure for table `system_status`
--

CREATE TABLE `system_status` (
  `id` int(11) NOT NULL,
  `device` varchar(30) NOT NULL,
  `ip` varchar(45) DEFAULT NULL,
  `last_seen` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `info` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `system_status`
--

INSERT INTO `system_status` (`id`, `device`, `ip`, `last_seen`, `info`) VALUES
(1, 'esp32dev', '192.168.1.6', '2026-10-20 21:04:04', 'servos+conveyor+ultrasonic OK'),
(14, 'esp32cam', '192.168.1.7', '2026-10-19 17:08:02', '');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int(11) NOT NULL,
  `username` varchar(50) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('admin','operator') NOT NULL DEFAULT 'operator',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `username`, `email`, `password_hash`, `role`, `created_at`) VALUES
(1, 'admin', 'admin@smartwaste.local', '$2y$10$FM2WIEb4BSMb62Q8IGUwhO3FAgfgaFdRcnFtkSwBKYojLg.02yJHu', 'admin', '2026-10-19 15:42:31'),
(2, 'operator', 'operator@smartwaste.local', '$2y$10$Dq0VYa..g/bBHqPgwdCfSeBzzsV6zUf.Y4nbFY/wDStJ4CNWY8zPO', 'operator', '2026-10-19 15:42:31');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `bins`
--
ALTER TABLE `bins`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `waste_type` (`waste_type`);

--
-- Indexes for table `detection_logs`
--
ALTER TABLE `detection_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_created` (`created_at`);

--
-- Indexes for table `fill_history`
--
ALTER TABLE `fill_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_bin_time` (`bin_id`,`recorded_at`);

--
-- Indexes for table `ml_predictions`
--
ALTER TABLE `ml_predictions`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `system_commands`
--
ALTER TABLE `system_commands`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_status` (`status`);

--
-- Indexes for table `system_status`
--
ALTER TABLE `system_status`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `device` (`device`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `idx_username` (`username`),
  ADD KEY `idx_email` (`email`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `bins`
--
ALTER TABLE `bins`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `detection_logs`
--
ALTER TABLE `detection_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=153;

--
-- AUTO_INCREMENT for table `fill_history`
--
ALTER TABLE `fill_history`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `ml_predictions`
--
ALTER TABLE `ml_predictions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=41;

--
-- AUTO_INCREMENT for table `system_commands`
--
ALTER TABLE `system_commands`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=135;

--
-- AUTO_INCREMENT for table `system_status`
--
ALTER TABLE `system_status`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=547;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `fill_history`
--
ALTER TABLE `fill_history`
  ADD CONSTRAINT `fill_history_ibfk_1` FOREIGN KEY (`bin_id`) REFERENCES `bins` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
