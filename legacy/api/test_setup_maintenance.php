<?php
// Maintenance Staff session setup for testing.
// Assumed: a maintenance user with id=99 exists in the users table.
// We'll set id=99 and adjust later if needed.
$setup_session = [
    'user_id'    => 99,
    'username'   => 'maintenance_staff',
    'email'      => 'maintenance@smartwaste.local',
    'role'       => 'maintenance',
    'logged_in'  => true,
];
