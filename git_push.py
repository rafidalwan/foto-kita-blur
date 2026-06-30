import subprocess
import os

def run_git_command(command):
    print(f"Executing: {command}")
    result = subprocess.run(command, shell=True, capture_output=True, text=True)
    if result.stdout:
        print("STDOUT:\n", result.stdout.strip())
    if result.stderr:
        print("STDERR:\n", result.stderr.strip())
    return result.returncode == 0

# 1. Initialize local repository with default branch 'main'
run_git_command("git init -b main")

# 2. Configure Git user identity locally and globally
run_git_command('git config user.name "RAFID ALWAN SHIDQI"')
run_git_command('git config user.email "rafidalwanz@gmail.com"')
run_git_command('git config --global user.name "RAFID ALWAN SHIDQI"')
run_git_command('git config --global user.email "rafidalwanz@gmail.com"')

# 3. Add all files to staging
run_git_command("git add .")

# 4. Commit files
run_git_command('git commit -m "initial commit: Foto Kita Blur web app and python script"')

# 5. Remove existing remote if any, then add the new origin
run_git_command("git remote remove origin")
run_git_command("git remote add origin https://github.com/rafidalwan/foto-kita-blur.git")

# 6. Push to main branch
print("Pushing to GitHub (if a login popup appears, please complete the authentication)...")
success = run_git_command("git push -u origin main")

if success:
    print("\nProject successfully pushed to GitHub repository!")
else:
    print("\nPush failed. If this is a credential/permission issue, please authenticate Git in your command prompt/browser.")
