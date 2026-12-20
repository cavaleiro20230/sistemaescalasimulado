# Weekly Work Scheduler - Full Stack Application

This project is a full-stack web application for managing weekly work schedules. It consists of a React frontend and a Node.js/Express backend with a MariaDB/MySQL database.

## Features

- **User Authentication**: Secure login system with JWT (JSON Web Tokens).
- **Role-Based Access Control (RBAC)**: A granular permission system defines what each role can see and do.
  - **`SUPER_ADMIN`**: Unrestricted access to all features, including system-wide settings (SMTP, LDAP).
  - **`ADMIN`**: Manages all schedules, users, and can view audit logs, but cannot change system-wide settings.
  - **`MANAGER`**: Can only view and edit the schedule for their own department.
  - **`COLLABORATOR`**: Read-only access to their own department's schedule.
- **Dynamic Schedule Management**: Add, update, and delete collaborators and their weekly schedules.
- **Persistent Data**: All data is stored in a MariaDB/MySQL database.
- **Admin Configuration Panel**: Configure application settings. Access to sections is based on permissions.
- **Server-Side Emailing**: Securely send schedule publications via email using server-side logic.
- **PDF Generation**: Client-side generation of schedule PDFs.
- **Audit Log**: A detailed history of all significant actions, accessible only to admins.
- **Statistics Dashboard**: Visualize weekly assignments with a dynamic dashboard.

---

## Setup and Installation

Follow these steps to get the application running locally.

### Prerequisites

- [Node.js](https://nodejs.org/) (v16 or later recommended)
- [MariaDB](https://mariadb.org/download/) or [MySQL](https://dev.mysql.com/downloads/mysql/) server installed and running.
- A database client like DBeaver, HeidiSQL, or the command line to set up the database.

---

### 1. Database Setup

1.  **Create the Database**:
    Open your database client and create a new database. For example:
    ```sql
    CREATE DATABASE schedule_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    ```

2.  **Import the Schema and Data**:
    - Navigate to the `backend/` directory.
    - Open the `database.txt` file.
    - Copy its content and execute it in your newly created database. This will create all the necessary tables and insert the initial seed data, including users for each role with pre-hashed passwords.

---

### 2. Backend Setup

1.  **Navigate to the Backend Directory**:
    ```bash
    cd backend
    ```

2.  **Install Dependencies**:
    ```bash
    npm install
    ```

3.  **Configure Environment Variables**:
    - In the `backend/` directory, create a new file named `.env`.
    - Copy the contents from `.env.example` into your new `.env` file.
    - **Fill in the values** in the `.env` file with your specific configuration.
    - **Important**: Replace database credentials with your own. Change `JWT_SECRET` to a unique, random, and secret string.

4.  **Run the Backend Server**:
    ```bash
    npm start
    ```
    O servidor unificado (Frontend + Backend) agora roda na porta `3000`. O frontend se comunica com o backend através do prefixo `/api`.

---

### 3. Frontend Setup

The frontend is designed to run in a development environment.

1.  **Run the Frontend**:
    Inicie o servidor com `npm run dev`.

---

### 4. Using the Application

1.  **Open the Application**: Open your web browser and navigate to the frontend URL.
2.  **Login**: You will be greeted with the login screen. You can use the default credentials seeded into the database (all have the password `password`):
    - **Super Admin**: `super.admin`
    - **Admin**: `admin.user`
    - **Manager**: `ti.coordinator`
    - **Collaborator (Read-Only)**: `ti.collaborator`
3.  **Explore**: The UI will dynamically adapt based on the permissions of the logged-in user.