import asyncio
from app.db.postgres import get_connection

def check_schema():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            # Check journey table columns
            print("Columns in 'journey' table:")
            cur.execute("""
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'journey';
            """)
            for row in cur.fetchall():
                print(row)

            print("\nCheck if 'chat_session' table exists:")
            cur.execute("""
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_name = 'chat_session'
                );
            """)
            print(cur.fetchone()[0])
            
    except Exception as e:
        print(f"Error: {e}")
    finally:
        conn.close()

if __name__ == "__main__":
    check_schema()
