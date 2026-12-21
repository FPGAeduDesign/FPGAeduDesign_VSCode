library ieee;
use ieee.std_logic_1164.all;

entity states_demo is
    port (
        clk        : in  std_logic;
        reset      : in  std_logic;
        led        : out std_logic;
        state_view : out std_logic_vector(1 downto 0)
    );
end entity;

architecture rtl of states_demo is
    type state_t is (uno, dos, tres);
    signal state : state_t := uno;
begin
    process(clk)
    begin
        if rising_edge(clk) then
            if reset = '1' then
                state <= uno;
            else
                case state is
                    when uno  => state <= dos;
                    when dos  => state <= tres;
                    when tres => state <= uno;
                end case;
            end if;
        end if;
    end process;

    -- Espejo digital explícito: también visible en la representación VCD.
    state_view <= "00" when state = uno else "01" when state = dos else "10";
    led <= '1' when state = dos else '0';
end architecture;
